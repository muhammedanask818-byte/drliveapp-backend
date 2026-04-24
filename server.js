// ============================================
// DrLiveApp Backend — server.js
// Sister NEXT click → Patient WhatsApp notification
// ============================================

const express = require('express');
const cors = require('cors');
const twilio = require('twilio');
require('dotenv').config();

const app = express();
app.use(cors());
app.use(express.json());

// Twilio setup
const TWILIO_SID = process.env.TWILIO_SID;
const TWILIO_TOKEN = process.env.TWILIO_TOKEN;
const TWILIO_FROM = process.env.TWILIO_FROM;

const twilioClient = twilio(TWILIO_SID, TWILIO_TOKEN);

// In-memory queue (replace with DB later)
let queue = [
  { phone: '8129750730', tokenNumber: 'T-45', patientName: 'Anand', status: 'waiting' },
  { phone: '8129750730', tokenNumber: 'T-46', patientName: 'Priya', status: 'waiting' },
  { phone: '8129750730', tokenNumber: 'T-47', patientName: 'Rajesh', status: 'waiting' },
];

let currentToken = null;

// Format phone for WhatsApp
function formatWhatsAppNumber(phone) {
  let clean = phone.toString().replace(/\D/g, '');
  if (clean.length === 10) clean = '91' + clean;
  return `whatsapp:+${clean}`;
}

// Send WhatsApp helper
async function sendWhatsApp(phone, message) {
  try {
    const to = formatWhatsAppNumber(phone);
    const result = await twilioClient.messages.create({
      from: TWILIO_FROM,
      to: to,
      body: message,
    });
    console.log(`✅ WhatsApp sent to ${to}: ${result.sid}`);
    return { success: true, sid: result.sid };
  } catch (err) {
    console.error(`❌ WhatsApp failed for ${phone}:`, err.message);
    return { success: false, error: err.message };
  }
}

// GET /queue
app.get('/queue', (req, res) => {
  res.json({
    currentToken,
    waiting: queue.filter(p => p.status === 'waiting'),
    total: queue.length,
  });
});

// POST /add-patient
app.post('/add-patient', async (req, res) => {
  const { phone, patientName } = req.body;
  if (!phone || !patientName) {
    return res.status(400).json({ success: false, error: 'phone & patientName required' });
  }
  const nextNum = queue.length + 45;
  const newPatient = {
    phone, tokenNumber: `T-${nextNum}`, patientName, status: 'waiting',
  };
  queue.push(newPatient);
  const waitCount = queue.filter(p => p.status === 'waiting').length;
  const msg = `🏥 *DrLiveApp — Token Confirmed*\n\nHello ${patientName} 👋\n\n🎫 Token: *${newPatient.tokenNumber}*\n⏳ Patients ahead: ${waitCount - 1}\n📍 Estimated wait: ~${(waitCount - 1) * 8} min\n\nRelax at home! We'll notify you when your turn is near. 🙏`;
  sendWhatsApp(phone, msg);
  res.json({ success: true, patient: newPatient });
});

/// POST /next-patient — Notify 2 upcoming patients
// Body: { current: {name, token}, waiting: [{name, phone, token}, ...] }
app.post('/next-patient', async (req, res) => {
  const { current, waiting } = req.body;

  if (!waiting || waiting.length === 0) {
    return res.json({ success: true, message: 'No one waiting', sent: 0 });
  }

  const results = [];

  // Message 1: First waiting → "You're NEXT!"
  if (waiting[0] && waiting[0].phone) {
    const msg1 = `🔔 *You're NEXT!*\n\nPlease come to the doctor's room now.\n\n🎫 Token: *${waiting[0].token}*\n\n— DrLiveApp`;
    const r1 = await sendWhatsApp(waiting[0].phone, msg1);
    results.push({ patient: waiting[0].name, status: r1.success ? 'sent' : 'failed' });
  }

  // Message 2: Second waiting → "2 patients ahead"
  if (waiting[1] && waiting[1].phone) {
    const msg2 = `⏰ *Get Ready*\n\n2 patients ahead of you.\n\n🎫 Token: *${waiting[1].token}*\n📍 Estimated: ~15 min\n\nPlease reach the hospital soon.\n\n— DrLiveApp`;
    const r2 = await sendWhatsApp(waiting[1].phone, msg2);
    results.push({ patient: waiting[1].name, status: r2.success ? 'sent' : 'failed' });
  }

  res.json({
    success: true,
    current: current,
    notified: results,
    total: results.length,
  });
});
// POST /test-whatsapp
app.post('/test-whatsapp', async (req, res) => {
  const { phone, message } = req.body;
  if (!phone || !message) {
    return res.json({ success: false, error: 'phone & message required' });
  }
  const result = await sendWhatsApp(phone, message);
  res.json(result);
});

// POST /reset — Clear queue (for testing)
app.post('/reset', (req, res) => {
  queue = [
    { token: 'T-45', name: 'Anand', phone: '8129750730', status: 'waiting' },
    { token: 'T-46', name: 'Priya', phone: '8129750730', status: 'waiting' },
    { token: 'T-47', name: 'Rajesh', phone: '8129750730', status: 'waiting' },
  ];
  currentToken = null;
  res.json({ success: true, message: 'Queue reset', queue });
});

// START SERVER
app.listen(3000, () => {
  console.log(`🏥 DrLiveApp backend running on http://localhost:3000`);
  console.log(`📱 Twilio FROM: ${process.env.TWILIO_FROM || 'NOT SET'}`);
});