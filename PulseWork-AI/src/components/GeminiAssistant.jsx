import {apiFetch,api} from "../api";
import { useEffect, useRef, useState } from "react";
import { Bot, X, Send, Sparkles, Trash2, LoaderCircle } from "lucide-react";
import "./GeminiAssistant.css";

const API_BASE_URL = (import.meta.env.VITE_API_URL || "http://localhost:5000").replace(/\/$/, "");

export default function GeminiAssistant() {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [interactionId, setInteractionId] = useState("");
  const endRef = useRef(null);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, loading, open]);

  const sendMessage = async (event) => {
    event?.preventDefault();
    const text = input.trim();
    if (!text || loading) return;
    const next = [...messages, { role: "user", text }];
    setMessages(next);
    setInput("");
    setError("");
    setLoading(true);
    try {
      const response = await apiFetch(`${API_BASE_URL}/api/ai/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text, previousInteractionId: interactionId || undefined }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || "Gemini request failed.");
      setInteractionId(data.interactionId || "");
      setMessages((current) => [...current, { role: "model", text: data.reply }]);
    } catch (err) {
      setError(err.message || "Could not reach Gemini.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="pw-gemini-root">
      {open && (
        <section className="pw-gemini-panel" aria-label="Gemini AI assistant">
          <header className="pw-gemini-header">
            <div className="pw-gemini-brand"><span className="pw-gemini-avatar"><Sparkles size={18} /></span><div><strong>Gemini Assistant</strong><small>Powered by Google Gemini</small></div></div>
            <div className="pw-gemini-actions">
              <button type="button" aria-label="Clear conversation" title="Clear conversation" onClick={() => { setMessages([]); setError(""); setInteractionId(""); }}><Trash2 size={17} /></button>
              <button type="button" aria-label="Close assistant" onClick={() => setOpen(false)}><X size={19} /></button>
            </div>
          </header>
          <div className="pw-gemini-messages">
            {messages.length === 0 && <div className="pw-gemini-welcome"><span><Bot size={25} /></span><strong>Hi! How can I help?</strong><p>Ask me anything. I'm here to help.</p></div>}
            {messages.map((message, index) => <div key={`${index}-${message.role}`} className={`pw-gemini-message ${message.role === "user" ? "is-user" : "is-model"}`}>{message.text}</div>)}
            {loading && <div className="pw-gemini-message is-model pw-gemini-loading"><LoaderCircle size={15} /> Thinking...</div>}
            {error && <p className="pw-gemini-error">{error}</p>}
            <div ref={endRef} />
          </div>
          <form className="pw-gemini-compose" onSubmit={sendMessage}>
            <input value={input} onChange={(event) => setInput(event.target.value)} placeholder="Message Gemini..." aria-label="Message Gemini" disabled={loading} />
            <button type="submit" aria-label="Send message" disabled={!input.trim() || loading}><Send size={17} /></button>
          </form>
          <div className="pw-gemini-disclaimer">AI can make mistakes. Check important information.</div>
        </section>
      )}
      <button className="pw-gemini-launcher" type="button" onClick={() => setOpen((value) => !value)} aria-label={open ? "Close Gemini assistant" : "Open Gemini assistant"} title="Gemini Assistant">
        {open ? <X size={23} /> : <><Sparkles size={19} /><span>AI Assistant</span></>}
      </button>
    </div>
  );
}
