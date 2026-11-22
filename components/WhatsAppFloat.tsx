"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { tryBuildWhatsAppLink } from "@/lib/whatsapp";

let messageSeq = 0;

function nextMessageId(prefix: string): string {
  messageSeq += 1;
  return `${prefix}-${messageSeq}`;
}

interface WhatsAppFloatProps {
  whatsappNumber?: string;
  shopName?: string;
  showVirtualTryOn?: boolean;
  showAiAssistant?: boolean;
}

interface RecommendationCard {
  slug: string;
  name: string;
  shape: string;
  price: string;
  image: string;
}

interface ChatMessage {
  id: string;
  sender: "ai" | "user";
  text: string;
  recommendations?: RecommendationCard[];
}

const BASE_PROMPTS = [
  "Best frames for a Round face?",
  "Compare Blue-Cut vs Photochromic lenses",
  "Show me Sunglasses & Aviators",
  "Shop location, timings & delivery?",
];

export default function WhatsAppFloat({
  whatsappNumber,
  shopName = "Mehar for Eyes",
  showVirtualTryOn = false,
  showAiAssistant = true,
}: WhatsAppFloatProps) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      sender: "ai",
      text: showVirtualTryOn
        ? `Welcome to ${shopName} Optical Concierge! Ask me about frames for your face shape, prescription lenses, shop timings, or trying frames on your face.`
        : `Welcome to ${shopName} Optical Concierge! Ask me about frames for your face shape, prescription lenses, shop timings, or frame recommendations.`,
    },
  ]);

  const scrollRef = useRef<HTMLDivElement | null>(null);

  const isProductDetail =
    pathname.startsWith("/collection/") && pathname !== "/collection";

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, open, sending]);

  if (pathname.startsWith("/admin")) return null;

  const whatsappHref = tryBuildWhatsAppLink(
    `Hi ${shopName} — I'd like help choosing frames or lenses.`,
    whatsappNumber,
  );

  if (!showAiAssistant) {
    if (!whatsappHref) return null;
    return (
      <div
        className={`fixed right-3 z-50 sm:right-5 ${
          isProductDetail ? "bottom-20 lg:bottom-5" : "bottom-3 sm:bottom-5"
        }`}
      >
        <a
          href={whatsappHref}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Chat with Optician on WhatsApp"
          className="flex items-center gap-2 rounded-full border-2 border-[#5AA2E6] bg-[#15181E] px-4 py-2.5 text-[#F4F2EC] shadow-[0_14px_34px_rgba(21,24,30,0.35)] transition-all hover:-translate-y-0.5 hover:border-[#7EC0FF]"
        >
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#5AA2E6] font-mono text-[10px] font-bold text-[#15181E]">
            WA
          </span>
          <span className="font-mono text-[10px] font-bold tracking-[0.14em] uppercase">
            Chat on WhatsApp ↗
          </span>
        </a>
      </div>
    );
  }

  const quickPrompts = showVirtualTryOn
    ? [...BASE_PROMPTS, "How does Virtual Face Try-On work?"]
    : BASE_PROMPTS;

  async function sendQuery(text: string) {
    const trimmed = text.trim();
    if (!trimmed || sending) return;

    const userMsg: ChatMessage = {
      id: nextMessageId("u"),
      sender: "user",
      text: trimmed,
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput("");
    setSending(true);

    const apiMessages = nextHistory
      .filter((m) => m.id !== "welcome")
      .slice(-8)
      .map((m) => ({
        role: m.sender === "user" ? "user" : "assistant",
        content: m.text,
      }));

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: apiMessages }),
      });
      const data = (await res.json().catch(() => null)) as {
        reply?: string;
        recommendations?: RecommendationCard[];
        error?: string;
      } | null;

      if (!res.ok || !data?.reply) {
        setMessages((prev) => [
          ...prev,
          {
            id: nextMessageId("e"),
            sender: "ai",
            text:
              data?.error ||
              "I couldn't reach our optical assistant right now — tap WhatsApp below to chat directly with our team.",
          },
        ]);
        return;
      }

      setMessages((prev) => [
        ...prev,
        {
          id: nextMessageId("a"),
          sender: "ai",
          text: data.reply as string,
          recommendations: data.recommendations,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: nextMessageId("e"),
          sender: "ai",
          text: "Network error — please try again or message our opticians directly on WhatsApp below.",
        },
      ]);
    } finally {
      setSending(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void sendQuery(input);
  }

  return (
    <div
      className={`fixed right-3 z-50 flex flex-col items-end gap-2.5 sm:right-5 ${
        isProductDetail ? "bottom-20 lg:bottom-5" : "bottom-3 sm:bottom-5"
      }`}
    >
      {open ? (
        <div className="flex h-[min(510px,calc(100dvh-5.5rem))] w-[calc(100vw-1.5rem)] max-w-[390px] flex-col overflow-hidden rounded-3xl border border-[#5AA2E6]/50 bg-[#F4F2EC] text-[#15181E] shadow-[0_28px_70px_rgba(15,18,24,0.4)]">
          {/* Chatbot Header */}
          <div className="flex items-center justify-between border-b border-white/10 bg-[#15181E] px-4 py-3 sm:py-3.5 text-[#F4F2EC]">
            <div className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-full border border-[#5AA2E6] bg-[#5AA2E6]/20 font-display text-xs sm:text-sm font-bold text-[#99CEFF] italic">
                AI
              </span>
              <div>
                <p className="font-display text-sm sm:text-base leading-none font-bold">
                  Mehar Optical AI Guide
                </p>
                <p className="mt-1 font-mono text-[8.5px] sm:text-[9px] tracking-[0.16em] text-[#82C3FF] uppercase">
                  ● ONLINE · FRAME &amp; RX STYLIST
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close AI Chatbot"
              className="rounded-full bg-white/10 px-2 py-0.5 sm:px-2.5 sm:py-1 font-mono text-xs text-white/80 hover:bg-white/20 hover:text-white"
            >
              ✕
            </button>
          </div>

          {/* Messages Stream */}
          <div
            ref={scrollRef}
            className="flex-1 space-y-3 overflow-y-auto bg-[#F4F2EC] p-3 sm:p-4"
          >
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.sender === "user" ? "items-end" : "items-start"
                }`}
              >
                <div
                  className={`max-w-[90%] sm:max-w-[88%] rounded-2xl px-3 py-2 sm:px-3.5 sm:py-2.5 text-xs leading-relaxed whitespace-pre-line ${
                    msg.sender === "user"
                      ? "bg-[#15181E] text-[#F4F2EC]"
                      : "border border-[#15181E]/12 bg-[#DCE2EC] text-[#15181E]"
                  }`}
                >
                  {msg.text}
                </div>

                {/* Recommended Frame Cards inside Chat */}
                {msg.recommendations && msg.recommendations.length > 0 ? (
                  <div className="mt-2 grid w-full grid-cols-2 gap-2">
                    {msg.recommendations.map((rec) => (
                      <Link
                        key={rec.slug}
                        href={`/collection/${rec.slug}`}
                        onClick={() => setOpen(false)}
                        className="group overflow-hidden rounded-xl border border-[#15181E]/15 bg-white p-2 shadow-sm transition hover:border-[#2B6CB0]"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={rec.image}
                          alt={rec.name}
                          className="h-16 sm:h-20 w-full rounded-lg object-cover"
                        />
                        <p className="mt-1 truncate font-display text-[11px] sm:text-xs font-bold text-[#15181E] group-hover:text-[#2B6CB0]">
                          {rec.name}
                        </p>
                        <div className="mt-0.5 flex items-center justify-between font-mono text-[9px]">
                          <span className="font-bold text-[#2B6CB0]">
                            {rec.price}
                          </span>
                          <span className="text-[#15181E]/60 uppercase">
                            {showVirtualTryOn ? "Try →" : "View →"}
                          </span>
                        </div>
                      </Link>
                    ))}
                  </div>
                ) : null}
              </div>
            ))}

            {sending ? (
              <div className="flex items-start">
                <div className="rounded-2xl border border-[#15181E]/12 bg-[#DCE2EC] px-3.5 py-2 text-xs text-[#15181E]/70">
                  Thinking…
                </div>
              </div>
            ) : null}

            {/* Quick Prompt Chips */}
            <div className="pt-1">
              <p className="mb-1.5 font-mono text-[8.5px] sm:text-[9px] font-bold tracking-wider text-[#15181E]/55 uppercase">
                SUGGESTED QUESTIONS:
              </p>
              <div className="flex flex-wrap gap-1">
                {quickPrompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={sending}
                    onClick={() => void sendQuery(prompt)}
                    className="rounded-full border border-[#2B6CB0]/35 bg-[#D8ECFF]/75 px-2.5 py-0.5 sm:py-1 font-mono text-[9px] sm:text-[9.5px] font-semibold text-[#1E4E8C] transition hover:bg-[#5AA2E6] hover:text-[#15181E] disabled:opacity-50"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Input Form + Direct WhatsApp Handoff */}
          <div className="border-t border-[#15181E]/12 bg-[#DCE2EC] p-2.5 sm:p-3">
            <form onSubmit={handleSubmit} className="flex gap-2">
              <input
                type="text"
                value={input}
                disabled={sending}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask about face shape, lenses, prices…"
                className="flex-1 rounded-full border border-[#15181E]/20 bg-[#F4F2EC] px-3.5 py-1.5 sm:py-2 text-xs text-[#15181E] placeholder:text-[#15181E]/45 focus:border-[#2B6CB0] focus:outline-none disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={sending || !input.trim()}
                className="rounded-full bg-[#15181E] px-3.5 sm:px-4 py-1.5 sm:py-2 font-mono text-[9.5px] sm:text-[10px] font-bold tracking-wider text-[#99CEFF] uppercase transition hover:bg-[#2B6CB0] hover:text-white disabled:opacity-50"
              >
                {sending ? "…" : "Send"}
              </button>
            </form>

            {whatsappHref ? (
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-full border border-[#15181E]/15 bg-[#F4F2EC] py-1.5 font-mono text-[9px] sm:text-[9.5px] font-bold tracking-wider text-[#15181E] uppercase transition hover:border-[#2B6CB0] hover:text-[#2B6CB0]"
              >
                <span>Or Chat Live with Optician on WhatsApp ↗</span>
              </a>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Floating Launcher Pill */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Open Optical AI Stylist & Help Guide"
        className="group flex items-center gap-2 rounded-full border-2 border-[#5AA2E6] bg-[#15181E] px-3.5 py-2.5 sm:px-4 sm:py-3 text-[#F4F2EC] shadow-[0_14px_34px_rgba(21,24,30,0.35)] transition-all hover:-translate-y-0.5 hover:border-[#7EC0FF]"
      >
        <span className="flex h-6 w-6 sm:h-7 sm:w-7 items-center justify-center rounded-full bg-[#5AA2E6] font-mono text-[10px] sm:text-[11px] font-bold text-[#15181E]">
          AI
        </span>
        <div className="text-left">
          <span className="block font-mono text-[9.5px] sm:text-[10.5px] font-bold tracking-[0.12em] sm:tracking-[0.14em] text-[#F4F2EC] uppercase">
            {open ? "Close Guide" : "Optical AI Stylist"}
          </span>
          <span className="block font-mono text-[8px] sm:text-[8.5px] tracking-wider text-[#99CEFF] uppercase">
            Fit · Lenses · WhatsApp
          </span>
        </div>
      </button>
    </div>
  );
}
