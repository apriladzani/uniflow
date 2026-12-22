import { fileURLToPath } from 'node:url';

const assetPath = (name) => fileURLToPath(new URL(`./assets/${name}`, import.meta.url));

const LOGO_CID = 'brand-logo@uniflow';
const PHOTO_CID = 'studio-photo@uniflow';
const FONT = "Inter,'Segoe UI',Helvetica,Arial,sans-serif";

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}

/** The logo set in Admin, or the built-in green clapperboard. Embedded, so it also shows while APP_URL is not public. */
function brandLogo(logo) {
  if (logo) {
    return {
      attachment: { filename: `logo.${logo.mime.split('/')[1]}`, content: logo.image, contentType: logo.mime, cid: LOGO_CID },
      // Outlook reads the height attribute; other clients keep wide logos inside max-width.
      html: `<img src="cid:${LOGO_CID}" alt="Uni Inside Media" height="44" style="display:block;height:44px;width:auto;max-width:180px;border:0;border-radius:10px;">`,
    };
  }
  return {
    attachment: { filename: 'logo.png', path: assetPath('logo-clapperboard.png'), cid: LOGO_CID },
    html: `<table role="presentation" cellpadding="0" cellspacing="0"><tr><td width="44" height="44" bgcolor="#7ED66F" align="center" valign="middle" style="border-radius:10px;"><img src="cid:${LOGO_CID}" alt="" width="24" height="24" style="display:block;margin:0 auto;border:0;"></td></tr></table>`,
  };
}

function button(href, label) {
  return `<!--[if mso]>
      <v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${href}" style="height:48px;width:440px;v-text-anchor:middle;" arcsize="21%" fillcolor="#7ED66F" stroke="f"><w:anchorlock/><center style="color:#17240F;font-family:Arial,sans-serif;font-size:15px;font-weight:bold;">${label}</center></v:roundrect>
      <![endif]-->
      <!--[if !mso]><!-- -->
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:16px;"><tr>
        <td align="center" bgcolor="#7ED66F" style="border-radius:10px;">
          <a href="${href}" style="display:block;padding:16px 24px;font-size:15px;line-height:1;font-weight:600;color:#17240F;text-decoration:none;">${label}</a>
        </td>
      </tr></table>
      <!--<![endif]-->`;
}

/** Follows the web login page: studio photo, a code box like its fields, and the green button. Tables and inline CSS, with <style> only for mobile and dark mode. */
export function passwordResetOtpEmail({ email, otp, expiresInMinutes, appUrl, logo = null }) {
  const safeEmail = escapeHtml(email);
  const subject = 'Your UniFlow password reset code';
  const preheader = `Use this code within ${expiresInMinutes} minutes to reset your UniFlow password. It works once.`;
  const year = new Date().getFullYear();
  const codeUrl = appUrl ? `${appUrl}/#forgot-password?email=${encodeURIComponent(email)}` : '';
  const restartUrl = appUrl ? `${appUrl}/#forgot-password` : '';
  const brand = brandLogo(logo);

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="color-scheme" content="light dark">
  <meta name="supported-color-schemes" content="light dark">
  <title>${subject}</title>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
  <style>
    @media (max-width:480px){
      .pad{padding:28px 24px!important}
      .em-otp{font-size:24px!important}
    }
    @media (prefers-color-scheme: dark){
      .em-page{background:#1B1B1A!important}
      .em-card{background:#252524!important;border-color:#383836!important}
      .em-title,.em-strong,.em-label,.em-link{color:#F1F0EC!important}
      .em-text{color:#B5B3AC!important}
      .em-otp{background:#1F1F1E!important;border-color:#4A4A47!important;color:#F1F0EC!important}
      .em-rule{border-color:#383836!important}
    }
  </style>
</head>
<body class="em-page" style="margin:0;padding:0;background:#F6F5F2;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${preheader}</div>
  <table class="em-page" role="presentation" width="100%" bgcolor="#F6F5F2" cellpadding="0" cellspacing="0">
  <tr><td align="center" style="padding:32px 16px;">
  <table class="em-card" role="presentation" width="520" cellpadding="0" cellspacing="0" style="max-width:520px;width:100%;font-family:${FONT};background:#FFFFFF;border:1px solid #E5E3DE;border-radius:16px;overflow:hidden;">
    <tr><td style="font-size:0;line-height:0;"><img src="cid:${PHOTO_CID}" alt="" width="520" style="display:block;width:100%;height:auto;border:0;border-radius:15px 15px 0 0;"></td></tr>
    <tr><td class="pad" style="padding:32px 40px 36px;">
      <table role="presentation" cellpadding="0" cellspacing="0"><tr>
        <td valign="middle">${brand.html}</td>
        <td class="em-title" valign="middle" style="padding-left:12px;font-size:16px;font-weight:600;color:#2B2B29;">Uni Inside Media</td>
      </tr></table>

      <h1 class="em-title" style="margin:28px 0 10px;font-size:26px;font-weight:600;line-height:1.2;letter-spacing:-0.02em;color:#2B2B29;">Reset your password</h1>
      <p class="em-text" style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#6B6964;">
        Enter this code to reset the password for <strong class="em-strong" style="font-weight:600;color:#2B2B29;">${safeEmail}</strong>. It expires in ${expiresInMinutes} minutes.
      </p>

      <p class="em-label" style="margin:0 0 8px;font-size:14px;font-weight:500;color:#2B2B29;">Your code</p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
        <td class="em-otp" bgcolor="#FFFFFF" style="padding:14px 16px;border:1px solid #D6D3CC;border-radius:10px;font-size:28px;line-height:1.2;font-weight:600;letter-spacing:.2em;color:#2B2B29;">${otp}</td>
      </tr></table>

      ${codeUrl ? button(escapeHtml(codeUrl), 'Enter code') : ''}
      ${restartUrl ? `<p style="margin:18px 0 0;text-align:center;font-size:14px;">
        <a class="em-link" href="${escapeHtml(restartUrl)}" style="color:#2B2B29;text-decoration:underline;">Use a different email</a>
      </p>` : ''}

      <p class="em-text em-rule" style="margin:28px 0 0;padding-top:20px;border-top:1px solid #E5E3DE;font-size:13px;line-height:1.6;color:#6B6964;">Never share this code with anyone. If you didn't ask for it, ignore this email and your password stays the same.</p>
    </td></tr>
  </table>
  <p class="em-text" style="margin:20px 0 0;font-family:${FONT};font-size:13px;color:#6B6964;">&copy; ${year} Uni Inside Media</p>
  </td></tr>
  </table>
</body>
</html>`;

  const text = `Reset your password

Enter this code to reset the password for ${email}. It expires in ${expiresInMinutes} minutes.

${otp}

Never share this code with anyone. If you didn't ask for it, ignore this email and your password stays the same.
${codeUrl ? `\nEnter the code here: ${codeUrl}\n` : ''}
© ${year} Uni Inside Media`;

  return { subject, html, text, attachments: [brand.attachment, { filename: 'studio.jpg', path: assetPath('studio.jpg'), cid: PHOTO_CID }] };
}
