const modelUrl = `${window.location.origin}/node_modules/@vladmandic/face-api/model/`;
const fallbackModelUrl = modelUrl;
const statusBox = document.getElementById('statusBox');
const loadIdBtn = document.getElementById('loadIdBtn');
const startCameraBtn = document.getElementById('startCameraBtn');
const stopCameraBtn = document.getElementById('stopCameraBtn');
const verifyFaceBtn = document.getElementById('verifyFaceBtn');
const voteBtn = document.getElementById('voteBtn');
const idPhotoInput = document.getElementById('idPhoto');
const fullNameInput = document.getElementById('fullName');
const idNumberInput = document.getElementById('idNumber');
const voterSelect = document.getElementById('voterSelect');
const loadDatabaseBtn = document.getElementById('loadDatabaseBtn');
const idPreview = document.getElementById('idPreview');
const idPreviewContainer = document.getElementById('idPreviewContainer');
const video = document.getElementById('video');
const canvas = document.getElementById('videoCanvas');

let idDescriptor = null;
let isVerified = false;
let videoStream = null;
let voters = [];
let selectedVoter = null;

stopCameraBtn.disabled = true;

function updateStatus(message, isError = false) {
  statusBox.textContent = message;
  statusBox.style.color = isError ? '#9d2335' : '#1c2230';
}

async function loadModels() {
  try {
    if (!window.faceapi || !faceapi.tf || !faceapi.nets) {
      throw new Error('Face API library did not load correctly.');
    }

    updateStatus('Initializing face detection backend…');
    await faceapi.tf.setBackend('cpu');
    await faceapi.tf.ready();
    updateStatus('CPU backend initialized. Loading face detection models…');
    await faceapi.nets.ssdMobilenetv1.loadFromUri(modelUrl);
    await faceapi.nets.faceLandmark68Net.loadFromUri(modelUrl);
    await faceapi.nets.faceRecognitionNet.loadFromUri(modelUrl);
    await loadDatabase();
    updateStatus('Models loaded. Select a voter record or upload your ID proof before verifying your face.');
  } catch (error) {
    console.error(error);
    try {
      updateStatus('Local model load failed. Trying the CDN fallback…');
      await faceapi.tf.setBackend('cpu');
      await faceapi.tf.ready();
      await faceapi.nets.ssdMobilenetv1.loadFromUri(fallbackModelUrl);
      await faceapi.nets.faceLandmark68Net.loadFromUri(fallbackModelUrl);
      await faceapi.nets.faceRecognitionNet.loadFromUri(fallbackModelUrl);
      await loadDatabase();
      updateStatus('Models loaded. Select a voter record or upload your ID proof before verifying your face.');
    } catch (fallbackError) {
      updateStatus('Model load failed. Check your internet connection or open this page via HTTP server.', true);
      console.error(fallbackError);
    }
  }
}

async function loadDatabase() {
  try {
    const response = await fetch('/api/voters');
    const data = await response.json();
    voters = data;
    voters.forEach((voter) => {
      const option = document.createElement('option');
      option.value = voter.idNumber;
      option.textContent = `${voter.fullName} (${voter.idNumber})`;
      voterSelect.appendChild(option);
    });
  } catch (error) {
    console.warn('Unable to load voter database.', error);
    updateStatus('Unable to load voter database. You can still vote with ID upload.', true);
  }
}

async function loadImage(url) {
  const image = new Image();
  image.crossOrigin = 'anonymous';
  image.src = url;
  return new Promise((resolve, reject) => {
    image.onload = () => resolve(image);
    image.onerror = reject;
  });
}

async function loadDatabaseRecord() {
  const selection = voterSelect.value;
  if (!selection) {
    updateStatus('Select a voter record from the database before loading.', true);
    return;
  }

  selectedVoter = voters.find((voter) => voter.idNumber === selection);
  if (!selectedVoter) {
    updateStatus('Selected voter record not found.', true);
    return;
  }

  fullNameInput.value = selectedVoter.fullName;
  idNumberInput.value = selectedVoter.idNumber;

  try {
    const image = await loadImage(selectedVoter.photo);
    const detection = await faceapi
      .detectSingleFace(image)
      .withFaceLandmarks()
      .withFaceDescriptor();

    if (!detection) {
      updateStatus('Unable to detect a face in the selected database image.', true);
      selectedVoter = null;
      return;
    }

    selectedVoter.descriptor = detection.descriptor;
    idDescriptor = detection.descriptor;
    idPreview.src = selectedVoter.photo;
    idPreview.hidden = false;
    idPreviewContainer.classList.add('visible');

    verifyFaceBtn.disabled = false;
    voteBtn.disabled = true;
    updateStatus('Loaded voter database ID. Now start the camera and verify the live face.');
  } catch (error) {
    updateStatus('Failed to load the registered ID image from the database.', true);
    console.error(error);
  }
}

function getVoteKey(idNumber) {
  return `vote-${idNumber.trim().toLowerCase()}`;
}

function canVoteNow(idNumber) {
  const stored = localStorage.getItem(getVoteKey(idNumber));
  if (!stored) return true;
  const lastVote = new Date(stored);
  const elapsedMs = Date.now() - lastVote.getTime();
  return elapsedMs >= 24 * 60 * 60 * 1000;
}

function setVoteTime(idNumber) {
  localStorage.setItem(getVoteKey(idNumber), new Date().toISOString());
}

async function loadIdProof() {
  const file = idPhotoInput.files[0];
  const name = fullNameInput.value.trim();
  const idNumber = idNumberInput.value.trim();

  if (!name || !idNumber || !file) {
    updateStatus('Enter name, ID number, and upload an image before loading your ID proof.', true);
    return;
  }

  const objectUrl = URL.createObjectURL(file);
  const image = new Image();
  image.src = objectUrl;

  await new Promise((resolve, reject) => {
    image.onload = resolve;
    image.onerror = reject;
  });

  idPreview.src = objectUrl;
  idPreview.hidden = false;
  idPreviewContainer.classList.add('visible');

  const detection = await faceapi
    .detectSingleFace(image)
    .withFaceLandmarks()
    .withFaceDescriptor();

  URL.revokeObjectURL(objectUrl);

  if (!detection) {
    updateStatus('No face found in the uploaded ID photo. Try a clearer image.', true);
    idDescriptor = null;
    verifyFaceBtn.disabled = true;
    return;
  }

  if (selectedVoter && selectedVoter.descriptor) {
    const matchDistance = faceapi.euclideanDistance(selectedVoter.descriptor, detection.descriptor);
    if (matchDistance > 0.55) {
      updateStatus('Uploaded ID photo does not match the selected voter record.', true);
      idDescriptor = null;
      verifyFaceBtn.disabled = true;
      return;
    }
    updateStatus('Uploaded ID matches the selected voter record. Start the camera to verify your live face.');
  } else {
    updateStatus('ID photo loaded successfully. Start the camera and verify your face.');
  }

  idDescriptor = detection.descriptor;
  verifyFaceBtn.disabled = false;
  isVerified = false;
  voteBtn.disabled = true;
}

async function startCamera() {
  if (videoStream) {
    updateStatus('Camera is already running.');
    return;
  }

  try {
    startCameraBtn.disabled = true;
    stopCameraBtn.disabled = false;
    videoStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
    video.srcObject = videoStream;
    updateStatus('Camera started. When ready, click Verify Face.');
  } catch (error) {
    startCameraBtn.disabled = false;
    stopCameraBtn.disabled = true;
    updateStatus('Unable to access the camera. Allow camera access and try again.', true);
    console.error(error);
  }
}

function stopCamera() {
  if (videoStream) {
    videoStream.getTracks().forEach((track) => track.stop());
    videoStream = null;
  }

  if (video.srcObject) {
    video.srcObject = null;
  }

  startCameraBtn.disabled = false;
  stopCameraBtn.disabled = true;
  updateStatus('Camera stopped.');
}

function drawBox(box) {
  const ctx = canvas.getContext('2d');
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#34a853';
  ctx.strokeRect(box.x, box.y, box.width, box.height);
}

async function verifyFace() {
  if (!idDescriptor) {
    updateStatus('Load your ID proof first.', true);
    return;
  }

  if (!videoStream) {
    updateStatus('Start the camera before verifying your face.', true);
    return;
  }

  const detection = await faceapi
    .detectSingleFace(video)
    .withFaceLandmarks()
    .withFaceDescriptor();

  if (!detection) {
    updateStatus('No face detected in the camera view. Please position your face clearly and try again.', true);
    return;
  }

  drawBox(detection.detection.box);
  const distance = faceapi.euclideanDistance(idDescriptor, detection.descriptor);

  const matchThreshold = 0.55;
  if (distance <= matchThreshold) {
    isVerified = true;
    voteBtn.disabled = false;
    updateStatus(`Face verified successfully. You can submit your vote now. (Match score: ${distance.toFixed(3)})`);
  } else {
    isVerified = false;
    voteBtn.disabled = true;
    updateStatus(`Face does not match the ID proof. Try again with better lighting. (Score: ${distance.toFixed(3)})`, true);
  }
}

async function submitVote() {
  const name = fullNameInput.value.trim();
  const idNumber = idNumberInput.value.trim();
  const selected = document.querySelector('input[name="candidate"]:checked');

  if (!name || !idNumber) {
    updateStatus('Name and ID number are required to submit your vote.', true);
    return;
  }

  if (!isVerified) {
    updateStatus('Complete face verification before voting.', true);
    return;
  }

  if (!selected) {
    updateStatus('Select a candidate before submitting your vote.', true);
    return;
  }

  if (!canVoteNow(idNumber)) {
    updateStatus('You have already voted in the last 24 hours. Please return later.', true);
    return;
  }

  try {
    const response = await fetch('/api/vote', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ idNumber, fullName: name, candidate: selected.value })
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.message || 'Unable to record vote.');
    }

    setVoteTime(idNumber);
    voteBtn.disabled = true;
    updateStatus(data.message || `Vote submitted for ${selected.value}. Thank you, ${name}! Your vote is registered and locked for 24 hours.`);
  } catch (error) {
    updateStatus(error.message, true);
    console.error(error);
  }
}

loadIdBtn.addEventListener('click', loadIdProof);
loadDatabaseBtn.addEventListener('click', loadDatabaseRecord);
startCameraBtn.addEventListener('click', startCamera);
stopCameraBtn.addEventListener('click', stopCamera);
verifyFaceBtn.addEventListener('click', verifyFace);
voteBtn.addEventListener('click', submitVote);

window.addEventListener('load', loadModels);
window.addEventListener('beforeunload', () => {
  if (videoStream) {
    videoStream.getTracks().forEach((track) => track.stop());
  }
});
