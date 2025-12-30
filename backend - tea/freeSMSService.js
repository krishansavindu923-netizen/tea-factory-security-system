const nodemailer = require('nodemailer');

// Load env defensively (app.js already does this)
require('dotenv').config();

// Sri Lankan mobile carriers email-to-SMS addresses
const getSMSEmail = (phoneNumber, carrier) => {
  // Remove +94 and spaces from phone number
  const cleanNumber = phoneNumber.replace('+94', '').replace(/\s/g, '');
  
  const carriers = {
    dialog: `${cleanNumber}@sms.dialog.lk`,
    mobitel: `${cleanNumber}@sms.mobitel.lk`,
    hutch: `${cleanNumber}@sms.hutch.lk`,
    airtel: `${cleanNumber}@sms.airtel.lk`
  };
  
  return carriers[carrier] || carriers.dialog;
};

const getEnv = (key) => {
  const val = process.env[key];
  return typeof val === 'string' && val.trim() !== '' ? val.trim() : undefined;
};

const EMAIL_USER =
  getEnv('EMAIL_USER') ||
  getEnv('ALERT_EMAIL_USER') ||
  getEnv('GMAIL_USER');

const EMAIL_APP_PASSWORD =
  getEnv('EMAIL_APP_PASSWORD') ||
  getEnv('ALERT_EMAIL_APP_PASSWORD') ||
  getEnv('GMAIL_APP_PASSWORD');

const loadSmsRecipients = () => {
  // Prefer JSON to avoid fragile parsing.
  // Example:
  // SMS_RECIPIENTS_JSON='[{"number":"+94770000000","carrier":"dialog","name":"Manager"}]'
  const raw = getEnv('SMS_RECIPIENTS_JSON');
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((r) => r && typeof r === 'object')
      .map((r) => ({
        number: String(r.number || '').trim(),
        carrier: String(r.carrier || 'dialog').trim(),
        name: String(r.name || 'Recipient').trim()
      }))
      .filter((r) => r.number);
  } catch (e) {
    console.error('❌ Invalid SMS_RECIPIENTS_JSON:', e.message);
    return [];
  }
};

// Send free SMS function
const sendFreeSMS = async (alertType, message) => {
  if (!EMAIL_USER || !EMAIL_APP_PASSWORD) {
    return {
      success: false,
      error:
        'Email credentials missing for SMS gateway. Set EMAIL_USER and EMAIL_APP_PASSWORD (or ALERT_EMAIL_USER/ALERT_EMAIL_APP_PASSWORD).',
      method: 'Email-to-SMS Gateway'
    };
  }

  const smsRecipients = loadSmsRecipients();
  if (!smsRecipients.length) {
    return {
      success: false,
      error:
        'No SMS recipients configured. Set SMS_RECIPIENTS_JSON to a JSON array of recipients.',
      method: 'Email-to-SMS Gateway'
    };
  }

  const emailSender = nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: EMAIL_USER,
      pass: EMAIL_APP_PASSWORD
    }
  });

  const smsMessage = `TEA FACTORY ALERT
Type: ${alertType}
${message}
Time: ${new Date().toLocaleTimeString()}
Location: Craig Tea Factory
URGENT!`;

  try {
    console.log(`📱 Sending free SMS alerts to ${smsRecipients.length} numbers...`);
    
    const smsPromises = smsRecipients.map(async ({ number, carrier, name }) => {
      const smsEmail = getSMSEmail(number, carrier);

      return await emailSender.sendMail({
        from: EMAIL_USER,
        to: smsEmail,
        subject: '', // Empty subject for SMS
        text: smsMessage.substring(0, 160) // SMS character limit
      });
    });

    await Promise.all(smsPromises);
    
    console.log('✅ Free SMS alerts sent successfully!');
    console.log(`📞 SMS sent to: ${smsRecipients.map(r => r.name + ' ' + r.number).join(', ')}`);
    
    return {
      success: true,
      smsCount: smsRecipients.length,
      recipients: smsRecipients.map(r => r.name),
      method: 'Email-to-SMS Gateway (FREE)'
    };
    
  } catch (error) {
    console.error('❌ Free SMS failed:', error.message);
    return {
      success: false,
      error: error.message,
      method: 'Email-to-SMS Gateway'
    };
  }
};

module.exports = { sendFreeSMS };
