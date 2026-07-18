const express = require('express');
const fs = require('fs');
const path = require('path');
const cors = require('cors');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const dataDir = path.join(__dirname, 'data');
const votersFile = path.join(dataDir, 'voters.json');
const votesFile = path.join(dataDir, 'votes.json');

app.use(cors());

function readJson(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8')) || {};
  } catch (error) {
    return null;
  }
}

function writeJson(filePath, value) {
  fs.writeFileSync(filePath, JSON.stringify(value, null, 2), 'utf8');
}

if (!fs.existsSync(votesFile)) {
  writeJson(votesFile, {});
}

app.use(express.json());
app.use(express.static(__dirname));

app.get('/api/voters', (req, res) => {
  const voters = readJson(votersFile);
  if (!voters) {
    return res.status(500).json({ message: 'Unable to load voter database.' });
  }
  res.json(voters);
});

app.put('/api/voters/:idNumber', (req, res) => {
  const { idNumber } = req.params;
  const { descriptor } = req.body;
  if (!descriptor || !Array.isArray(descriptor)) {
    return res.status(400).json({ message: 'Descriptor is required and must be an array.' });
  }

  const voters = readJson(votersFile);
  if (!voters) {
    return res.status(500).json({ message: 'Unable to load voter database.' });
  }

  const voter = voters.find(v => v.idNumber === idNumber);
  if (!voter) {
    return res.status(404).json({ message: 'Voter not found.' });
  }

  voter.descriptor = descriptor;
  writeJson(votersFile, voters);
  res.json({ message: 'Descriptor updated.' });
});

app.post('/api/vote', (req, res) => {
  const { idNumber, fullName, candidate } = req.body;
  if (!idNumber || !fullName || !candidate) {
    return res.status(400).json({ message: 'ID number, name, and candidate are required.' });
  }

  const votes = readJson(votesFile);
  if (votes === null) {
    return res.status(500).json({ message: 'Unable to access vote storage.' });
  }

  const key = idNumber.trim().toUpperCase();
  const record = votes[key];
  const now = new Date();

  if (record) {
    const lastVote = new Date(record.lastVote);
    const elapsed = now.getTime() - lastVote.getTime();
    const limit = 24 * 60 * 60 * 1000;
    if (elapsed < limit) {
      const hours = Math.floor((limit - elapsed) / (60 * 60 * 1000));
      const minutes = Math.floor(((limit - elapsed) % (60 * 60 * 1000)) / (60 * 1000));
      return res.status(400).json({
        message: `You have already voted within 24 hours. Please wait ${hours}h ${minutes}m before voting again.`
      });
    }
  }

  votes[key] = {
    fullName: fullName.trim(),
    candidate,
    lastVote: now.toISOString()
  };

  writeJson(votesFile, votes);
  res.json({ message: `Vote recorded for ${fullName}. Thank you for voting!` });
});

function startServer(port) {
  const server = app.listen(port, () => {
    console.log(`Server is running at http://localhost:${port}`);
  });

  server.on('error', (error) => {
    if (error.code === 'EADDRINUSE') {
      console.warn(`Port ${port} is busy. Trying ${port + 1}...`);
      server.close(() => startServer(port + 1));
    } else {
      throw error;
    }
  });
}

startServer(PORT);
