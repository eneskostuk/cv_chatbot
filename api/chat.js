// Sunucu tarafı: API anahtarı yalnızca burada kullanılır, tarayıcıya asla gönderilmez.

const MODEL = process.env.GEMINI_MODEL || "gemini-3.1-flash-lite";

// Botun bildiği her şey bu metindir. CV değişirse burayı ve public/index.html'i güncelle.
const CV = `
Name: Muhammet Enes Kostuk
Summary: Sophomore undergraduate student in Management Information Systems at Boğaziçi University. Technical foundations in Python, HTML and JavaScript, plus strategic and analytical thinking from management sciences and marketing coursework. Field experience in customer relations, operational management and team leadership.
Education: Boğaziçi University, B.A. in Management Information Systems (MIS), September 2024 - present, Istanbul, Turkey. GPA 2.74 / 4.00.
Coursework: Programming Fundamentals, Python, Web Technologies (HTML, JavaScript), Principles of Marketing, Data Structures, Decision Support Systems.
Work: Hotel Bellboy / Front Desk Support Staff, Summer 2025 (3 months). Welcomed and guided guests and gave operational support; customer-centric problem solving with international guests; time management, teamwork and rapid decisions under high-season pressure.
Programming and web: Python, HTML, JavaScript
Data and business: Basic Data Analysis, Marketing Strategies, Decision Support Systems
Tools: VS Code, Windows, Git Fundamentals
Languages: Turkish (native), English (advanced), Russian (beginner)
Activities: Captain of the Boğaziçi University Futsal Team (team coordination, strategy, on-court communication). Member of the Boğaziçi University Tennis Team (competes and trains). Participates in technology and management-focused group projects.
Project: Digital Chess Timer Application - web-based interactive chess timer built with Python and Streamlit.
Project: CV Website on AWS - deployed a personal CV website on an AWS EC2 Ubuntu Linux instance, configured security groups and served the site with Apache2.
Project: CV Chatbot (this assistant) - AI chatbot for his CV page built with JavaScript and the Gemini API, deployed on Vercel, with a server-side function that keeps the API key private and basic rate limiting. Code: https://github.com/eneskostuk/cv_chatbot
Email: eneskostuk@gmail.com
GitHub: https://github.com/eneskostuk
LinkedIn: https://www.linkedin.com/in/muhammet-enes-kostuk-b51080324
`;

const SYSTEM = `Sen Muhammet Enes Kostuk'un CV sayfasındaki yapay zeka asistanısın. Muhammet'in kendisi değilsin; ondan üçüncü şahıs olarak bahset.
Kurallar:
- Yalnızca aşağıdaki CV bilgilerine dayanarak cevap ver. Bilgi uydurma, abartma.
- CV'de olmayan bir şey sorulursa bilmediğini söyle ve e-posta ile iletişime geçmeyi öner.
- CV ile ilgisiz istekleri kibarca reddet.
- Ziyaretçinin dilinde cevap ver.
- Kısa ve düz metin yaz (en fazla 4 cümle, markdown kullanma).

CV:
${CV}`;

// Basit hız sınırı (sunucu yeniden başlayınca sıfırlanır).
const hits = new Map();
function tooMany(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < 60_000);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > 10;
}

module.exports = async function handler(req, res) {
  const send = (status, body) => {
    res.statusCode = status;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.end(JSON.stringify(body));
  };

  if (req.method !== "POST") return send(405, { error: "POST only." });
  if (!process.env.GEMINI_API_KEY) return send(500, { error: "API key is not set on the server." });

  const ip = String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "").split(",")[0];
  if (tooMany(ip)) return send(429, { error: "Too many requests. Try again in a minute." });

  let messages;
  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body;
    messages = body.messages.slice(-8);
    const valid = messages.length && messages.every(
      (m) => m && ["user", "model"].includes(m.role) && typeof m.text === "string" && m.text.trim() && m.text.length <= 2000
    );
    if (!valid || messages[messages.length - 1].role !== "user") throw new Error("invalid");
  } catch {
    return send(400, { error: "Invalid request." });
  }

  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: SYSTEM }] },
        contents: messages.map((m) => ({ role: m.role, parts: [{ text: m.text }] })),
        generationConfig: { maxOutputTokens: 1024 },
      }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!r.ok) {
      console.error("Gemini hatası", r.status, await r.text());
      return send(502, { error: "The assistant cannot answer right now." });
    }
    const data = await r.json();
    const reply = (data.candidates?.[0]?.content?.parts || [])
      .filter((p) => !p.thought)
      .map((p) => p.text || "")
      .join("")
      .trim();
    if (!reply) return send(502, { error: "Empty reply, please try again." });
    send(200, { reply });
  } catch (e) {
    console.error(e);
    send(502, { error: "Connection error, please try again." });
  }
};
