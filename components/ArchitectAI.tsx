
import React, { useState, useRef, useEffect } from 'react';
import { GoogleGenAI, Type, FunctionDeclaration } from "@google/genai";
import { Send, Bot, User, Sparkles, Loader2, Phone, Calendar as CalendarIcon, Clock } from 'lucide-react';
import { Brand } from '../types';

interface ArchitectAIProps {
  brand: Brand;
  isWedding: boolean;
  isTwizted: boolean;
  isPocketopia: boolean;
  interestOptions: string[];
  onSchedule: (data: {
    name: string;
    email: string;
    phone: string;
    date: number;
    time: string;
    interest?: string;
  }) => Promise<void>;
}

export const ArchitectAI: React.FC<ArchitectAIProps> = ({ 
  brand, 
  isWedding, 
  isTwizted, 
  isPocketopia, 
  interestOptions,
  onSchedule 
}) => {
  const [messages, setMessages] = useState<{role: 'user' | 'assistant', content: string}[]>([
    { role: 'assistant', content: `Hello! I'm the ${brand.name} Architect AI. How can I help you with our services or scheduling your consultation today?` }
  ]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const scheduleAppointmentDeclaration: FunctionDeclaration = {
    name: "scheduleAppointment",
    description: "Schedules a consultation appointment with the user. All parameters must be collected from the user first.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        name: { type: Type.STRING, description: "The full name of the user." },
        email: { type: Type.STRING, description: "The email address of the user." },
        phone: { type: Type.STRING, description: "The phone number of the user." },
        date: { type: Type.INTEGER, description: "The day of the month (1-31) for June 2025." },
        time: { type: Type.STRING, description: "The requested time slot (e.g., '10:00 AM')." },
        interest: { type: Type.STRING, description: "The specific service or app type of interest.", enum: interestOptions }
      },
      required: ["name", "email", "phone", "date", "time"]
    }
  };

  const handleSend = async () => {
    if (!input.trim() || isLoading) return;

    const userMessage = input.trim();
    setInput('');
    setMessages(prev => [...prev, { role: 'user', content: userMessage }]);
    setIsLoading(false); // Reset to ensure we can set it true
    setIsLoading(true);

    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY as string });
      
      const contents = messages.map(m => ({
        role: m.role === 'user' ? 'user' : 'assistant',
        parts: [{ text: m.content }]
      }));
      contents.push({ role: 'user', parts: [{ text: userMessage }] });

      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents,
        config: {
          systemInstruction: `You are the ${brand.name} Architect AI, a specialized assistant for ${brand.name} (a division of Hektic Hub). 
          
          Brand Context:
          - Name: ${brand.name}
          - Services: ${brand.description}
          - Category: ${brand.category}
          
          Your primary tasks:
          1. Provide expert knowledge about our ${brand.category} services.
          2. Help users schedule consultations. You MUST collect: Name, Email, Phone Number, Date (June 2025, days 1-31), and Time slot.
          3. Once you have ALL the required info (name, email, phone, date, time), call the 'scheduleAppointment' function.
          
          Tone: Professional, expert, and aligned with ${isWedding ? 'romantic/elegant' : 'futuristic/edgy'} brand identity.
          Restrictions: Keep responses concise. Do not deviate from brand services.`,
          temperature: 0.7,
          tools: [{ functionDeclarations: [scheduleAppointmentDeclaration] }]
        },
      });

      const functionCalls = response.functionCalls;
      if (functionCalls && functionCalls.length > 0) {
        const call = functionCalls[0];
        if (call.name === 'scheduleAppointment') {
          const args = call.args as any;
          try {
            await onSchedule({
              name: args.name,
              email: args.email,
              phone: args.phone,
              date: args.date,
              time: args.time,
              interest: args.interest
            });
            setMessages(prev => [...prev, { 
              role: 'assistant', 
              content: `Excellent! I've successfully scheduled your ${brand.name} consultation for June ${args.date}, 2025 at ${args.time}. We've sent a confirmation to ${args.email}. We look forward to working with you!` 
            }]);
          } catch (err) {
            setMessages(prev => [...prev, { role: 'assistant', content: "I encountered an error while trying to book your appointment. Please try again or use the manual calendar." }]);
          }
        }
      } else {
        const aiText = response.text || "I'm sorry, I couldn't process that. Please try again.";
        setMessages(prev => [...prev, { role: 'assistant', content: aiText }]);
      }
    } catch (error) {
      console.error("AI Error:", error);
      setMessages(prev => [...prev, { role: 'assistant', content: "Connection to the neural network interrupted. Please check your signal and try again." }]);
    } finally {
      setIsLoading(false);
    }
  };

  const accentColor = isWedding ? 'rose' : 'red';

  return (
    <div className={`mt-8 glass-card rounded-[2rem] border ${isWedding ? 'border-rose-100' : 'border-white/10'} overflow-hidden flex flex-col h-[450px] shadow-2xl`}>
      <div className={`${isWedding ? 'bg-rose-50' : 'bg-red-600/10'} px-6 py-4 border-b ${isWedding ? 'border-rose-100' : 'border-white/10'} flex items-center justify-between`}>
        <div className="flex items-center gap-3">
          <div className={`p-2 ${isWedding ? 'bg-rose-500' : 'bg-red-600'} rounded-lg shadow-lg`}>
            <Sparkles className="w-4 h-4 text-white" />
          </div>
          <div>
            <h4 className={`font-futuristic text-xs font-black uppercase tracking-widest ${isWedding ? 'text-rose-900' : 'text-white'}`}>Architect AI</h4>
            <p className={`text-[10px] ${isWedding ? 'text-rose-400' : 'text-gray-500'} uppercase tracking-tighter`}>{brand.name} Intelligence</p>
          </div>
        </div>
        <div className="flex gap-2">
          <div className={`flex items-center gap-1 text-[10px] font-bold uppercase ${isWedding ? 'text-rose-400' : 'text-gray-500'}`}>
            <div className={`w-1.5 h-1.5 rounded-full ${isWedding ? 'bg-rose-500' : 'bg-red-500'} animate-pulse`} />
            Live
          </div>
        </div>
      </div>

      <div ref={scrollRef} className={`flex-1 overflow-y-auto p-6 space-y-4 no-scrollbar ${isWedding ? 'bg-rose-50/30' : 'bg-black/20'}`}>
        {messages.map((msg, i) => (
          <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'} animate-fade-in`}>
            <div className={`max-w-[85%] p-4 rounded-2xl flex gap-3 shadow-sm ${
              msg.role === 'user' 
                ? `${isWedding ? 'bg-rose-600' : 'bg-red-600/20'} text-white rounded-tr-none border ${isWedding ? 'border-rose-500' : 'border-red-600/30'}` 
                : `${isWedding ? 'bg-white text-rose-900' : 'bg-white/5 text-gray-300'} rounded-tl-none border ${isWedding ? 'border-rose-100' : 'border-white/10'}`
            }`}>
              <div className="flex-shrink-0 mt-1">
                {msg.role === 'user' ? <User className="w-4 h-4" /> : <Bot className={`w-4 h-4 ${isWedding ? 'text-rose-600' : 'text-red-500'}`} />}
              </div>
              <p className={`text-sm ${isWedding ? 'font-normal' : 'font-light'} leading-relaxed`}>{msg.content}</p>
            </div>
          </div>
        ))}
        {isLoading && (
          <div className="flex justify-start animate-pulse">
            <div className={`${isWedding ? 'bg-white' : 'bg-white/5'} p-4 rounded-2xl rounded-tl-none border ${isWedding ? 'border-rose-100' : 'border-white/10'}`}>
              <Loader2 className={`w-4 h-4 ${isWedding ? 'text-rose-600' : 'text-red-500'} animate-spin`} />
            </div>
          </div>
        )}
      </div>

      <div className={`p-4 ${isWedding ? 'bg-white/80' : 'bg-black/40'} border-t ${isWedding ? 'border-rose-100' : 'border-white/10'}`}>
        <div className="relative">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSend()}
            placeholder={isWedding ? "Ask about our wedding services..." : "Ask about our services or scheduling..."}
            className={`w-full ${isWedding ? 'bg-rose-50 text-rose-900 placeholder:text-rose-300 border-rose-200' : 'bg-white/5 text-white placeholder:text-gray-500 border-white/10'} border rounded-2xl py-4 pl-5 pr-14 text-sm focus:outline-none focus:ring-2 ${isWedding ? 'focus:ring-rose-500' : 'focus:ring-red-600'} transition-all shadow-inner`}
          />
          <button 
            onClick={handleSend}
            disabled={isLoading || !input.trim()}
            className={`absolute right-2 top-1/2 -translate-y-1/2 p-3 ${isWedding ? 'text-rose-600 hover:text-rose-700' : 'text-red-500 hover:text-red-400'} disabled:opacity-50 transition-all transform active:scale-90`}
          >
            <Send className="w-5 h-5" />
          </button>
        </div>
        <div className="mt-3 flex items-center justify-center gap-4 text-[9px] uppercase tracking-widest font-bold opacity-40">
           <span className="flex items-center gap-1"><Phone className="w-2 h-2" /> Voice Ready</span>
           <span className="flex items-center gap-1"><CalendarIcon className="w-2 h-2" /> Smart Booking</span>
           <span className="flex items-center gap-1"><Clock className="w-2 h-2" /> 24/7 Support</span>
        </div>
      </div>
    </div>
  );
};
