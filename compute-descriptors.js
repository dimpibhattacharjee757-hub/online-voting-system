const fs = require('fs');
const path = require('path');
const { Canvas, Image, ImageData } = require('canvas');
const faceapi = require('@vladmandic/face-api');
const https = require('https');
const http = require('http');

const dataDir = path.join(__dirname, 'data');
const votersFile = path.join(dataDir, 'voters.json');

async function loadImageFromUrl(url) {
  return new Promise((resolve, reject) => {
    const protocol = url.startsWith('https') ? https : http;
    protocol.get(url, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => {
        const buffer = Buffer.concat(chunks);
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = buffer;
      });
    }).on('error', reject);
  });
}

async function computeDescriptors() {
  await faceapi.tf.setBackend('cpu');
  await faceapi.tf.ready();

  await faceapi.nets.ssdMobilenetv1.loadFromDisk(path.join(__dirname, 'models'));
  await faceapi.nets.faceLandmark68Net.loadFromDisk(path.join(__dirname, 'models'));
  await faceapi.nets.faceRecognitionNet.loadFromDisk(path.join(__dirname, 'models'));

  const voters = JSON.parse(fs.readFileSync(votersFile, 'utf8'));

  for (const voter of voters) {
    try {
      console.log(`Processing ${voter.fullName}...`);
      const img = await loadImageFromUrl(voter.photo);
      const detection = await faceapi
        .detectSingleFace(img)
        .withFaceLandmarks()
        .withFaceDescriptor();

      if (detection) {
        voter.descriptor = Array.from(detection.descriptor);
        console.log(`Descriptor computed for ${voter.fullName}`);
      } else {
        console.log(`No face detected for ${voter.fullName}`);
      }
    } catch (error) {
      console.error(`Error processing ${voter.fullName}:`, error);
    }
  }

  fs.writeFileSync(votersFile, JSON.stringify(voters, null, 2));
  console.log('Descriptors computed and saved.');
}

computeDescriptors().catch(console.error);