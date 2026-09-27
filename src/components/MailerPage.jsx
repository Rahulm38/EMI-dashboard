import { useRef, useState } from 'react';
import { Mail } from 'lucide-react';
import emailReportHtml from '../../email-templates/email-report.html?raw';
import './MailerPage.css';

const MailerPage = () => {
  const iframeRef = useRef(null);
  const [frameHeight, setFrameHeight] = useState(2600);

  const resizePreview = () => {
    const doc = iframeRef.current?.contentDocument;
    if (!doc) return;
    const height = Math.max(
      doc.body?.scrollHeight || 0,
      doc.documentElement?.scrollHeight || 0,
      1800
    );
    setFrameHeight(height + 24);
  };

  return (
    <main className="mailer-page" aria-labelledby="mailer-title">
      <div className="mailer-page-heading">
        <div>
          <p className="mailer-eyebrow"><span className="mailer-eyebrow-dot" /> SYNTHETIC EMI REPORT</p>
          <h2 id="mailer-title">EMI Mailer</h2>
          <p className="mailer-intro">
            Preview of the sanitized demo email report used in this open-source dashboard.
          </p>
        </div>
        <div className="mailer-delay-pill">
          <span className="mailer-delay-count">DEMO</span>
          <span>
            <strong>SYNTHETIC DATA</strong>
            <small>No real customer or bank data</small>
          </span>
        </div>
      </div>

      <section className="mailer-frame" aria-label="EMI email preview">
        <div className="mailer-frame-bar">
          <div className="mailer-window-dots" aria-hidden="true"><span /><span /><span /></div>
          <span className="mailer-frame-label">EMAIL PREVIEW</span>
          <span className="mailer-scheduled">
            <Mail size={14} />
            Sanitized demo HTML
          </span>
        </div>

        <iframe
          ref={iframeRef}
          title="EMI dashboard email report preview"
          srcDoc={emailReportHtml}
          onLoad={resizePreview}
          style={{
            display: 'block',
            width: '100%',
            height: `${frameHeight}px`,
            border: 0,
            background: '#F0EFEA',
          }}
        />
      </section>

      <div className="mailer-page-footnote">
        <span className="mailer-footnote-icon"><Mail size={14} /></span>
        <p>
          This preview is intentionally static and synthetic. The original branding, report dates,
          timestamps and portfolio figures have been replaced with demo values.
        </p>
      </div>
    </main>
  );
};

export default MailerPage;
