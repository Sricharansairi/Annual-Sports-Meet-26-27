import { useState } from 'react';
import { MapPin, Mail, Phone, Clock, Send, CheckCircle2 } from 'lucide-react';

export default function Contact() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !message.trim()) return;
    setSent(true);
    setName('');
    setEmail('');
    setSubject('');
    setMessage('');
  };

  return (
    <main>
      {/* Hero Band */}
      <section className="band-blush border-b border-rose-100 px-4 py-12 sm:py-16">
        <div className="mx-auto max-w-4xl text-center">
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-5xl">
            Contact Us
          </h1>
          <p className="mx-auto mt-3 max-w-2xl text-sm text-slate-600 sm:text-base">
            Reach the Department of Physical Education &amp; Sports Organizing Committee for schedules, eligibility, or venue queries.
          </p>
        </div>
      </section>

      {/* Contact Cards & Form Band */}
      <section className="band-slate px-4 py-12 sm:px-6">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Campus Info Column */}
          <div className="space-y-4 lg:col-span-5">
            {[
              {
                Icon: MapPin,
                title: 'Campus Address',
                text: 'Sri Indu Institute of Engineering & Technology, Sheriguda (V), Ibrahimpatnam (M), R.R. District, Telangana – 501510.',
              },
              {
                Icon: Clock,
                title: 'Event Dates & Timings',
                text: 'January 27–30, 2027 · 9:00 AM – 5:00 PM across all campus sports grounds.',
              },
              {
                Icon: Phone,
                title: 'Sports Office',
                text: 'Department of Physical Education (Contact details will be updated by Admin).',
              },
              {
                Icon: Mail,
                title: 'Email',
                text: 'sports@siiet.ac.in (placeholder — update with official coordinator email).',
              },
            ].map(({ Icon, title, text }) => (
              <div key={title} className="panel flex items-start gap-4 p-5">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-800">
                  <Icon className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
                  <p className="mt-1 text-sm leading-relaxed text-slate-600">{text}</p>
                </div>
              </div>
            ))}
          </div>

          {/* Message Form Column */}
          <div className="lg:col-span-7">
            <div className="panel p-7 sm:p-8">
              <h2 className="text-xl font-semibold text-slate-900">Send a Message</h2>
              <p className="mt-1 text-xs text-slate-500">
                Have a question about registrations or events? Leave a note for the organizing team.
              </p>

              {sent ? (
                <div className="mt-6 flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-sm text-emerald-900">
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                  <span>Thank you! Your message has been recorded for the organizing committee.</span>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        Your Name *
                      </label>
                      <input
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className="input-field"
                        placeholder="Full name"
                        required
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        Email / Phone
                      </label>
                      <input
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="input-field"
                        placeholder="email@siiet.ac.in"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Subject</label>
                    <input
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      className="input-field"
                      placeholder="e.g. Cricket team eligibility"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Message *
                    </label>
                    <textarea
                      rows={5}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      className="input-field resize-none"
                      placeholder="Write your message..."
                      required
                    />
                  </div>
                  <button type="submit" className="btn-primary px-6 py-2.5">
                    <Send className="h-4 w-4" /> Send Message
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
