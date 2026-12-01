// Sunucu tarafı: API anahtarı yalnızca burada kullanılır, tarayıcıya asla gönderilmez.

const MODEL = process.env.GEMINI_MODEL || "gemini-3.1-flash-lite";

// Botun bildiği her şey bu metindir. CV değişirse burayı ve public/index.html'i güncelle.
const CV = `
Ad: Muhammet Enes Kostuk
Okul: Boğaziçi Üniversitesi, Yönetim Bilişim Sistemleri (MIS), lisans, Eylül 2024 - devam ediyor. İstanbul, Türkiye.
GNO: 2.74 / 4.00
Dersler: Programlama temelleri, Python, web teknolojileri (HTML, JavaScript), pazarlama ilkeleri, veri yapıları ve karar sistemleri.
İş deneyimi: Otel Bellboy / Resepsiyon Destek Personeli, Yaz 2024 (3 ay). Misafir karşılama, yönlendirme ve operasyonel destek; çok uluslu misafirlerle iletişim ve problem çözme; yoğun sezonda zaman yönetimi, ekip çalışması, stres altında hızlı karar alma.
Programlama ve web: Python, HTML, JavaScript
Veri ve işletme: Temel veri analizi, pazarlama stratejileri, karar destek sistemleri
Araçlar: VS Code, Windows, Git temelleri
Diller: Türkçe (ana dil), İngilizce (ileri), Rusça (başlangıç)
Proje: Dijital Zamanlayıcı Uygulaması - Python ve Streamlit ile web tabanlı interaktif dijital satranç zamanlayıcısı.
Aktiviteler: Üniversitede teknoloji ve yönetim odaklı grup projelerinde aktif rol.
E-posta: eneskostuk@gmail.com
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

  if (req.method !== "POST") return send(405, { error: "Yalnızca POST." });
  if (!process.env.GEMINI_API_KEY) return send(500, { error: "Sunucuda API anahtarı tanımlı değil." });

  const ip = String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "").split(",")[0];
  if (tooMany(ip)) return send(429, { error: "Çok fazla istek. Bir dakika sonra tekrar deneyin." });

  let messages;
  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body;
    messages = body.messages.slice(-8);
    const valid = messages.length && messages.every(
      (m) => m && ["user", "model"].includes(m.role) && typeof m.text === "string" && m.text.trim() && m.text.length <= 2000
    );
    if (!valid || messages[messages.length - 1].role !== "user") throw new Error("invalid");
  } catch {
    return send(400, { error: "Geçersiz istek." });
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
      return send(502, { error: "Asistan şu anda cevap veremiyor." });
    }
    const data = await r.json();
    const reply = (data.candidates?.[0]?.content?.parts || [])
      .filter((p) => !p.thought)
      .map((p) => p.text || "")
      .join("")
      .trim();
    if (!reply) return send(502, { error: "Boş cevap alındı, tekrar deneyin." });
    send(200, { reply });
  } catch (e) {
    console.error(e);
    send(502, { error: "Bağlantı hatası, tekrar deneyin." });
  }
};
