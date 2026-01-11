const express = require("express");
const OpenAI = require("openai");
const dotenv = require("dotenv");
const fs = require("fs");
const path = require("path");

dotenv.config();

const app = express();
app.use(express.json());
app.use(express.static(".")); // serves images + index.html, assets, etc.

const client = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
});

// ---------- LOAD SURVIVAL GUIDE TEXT ----------

// English Survival Guide text
let survivalGuideEN = "";
try {
  survivalGuideEN = fs.readFileSync(
    path.join(__dirname, "survival_guide_en.txt"),
    "utf8"
  );
} catch (err) {
  console.error("Could not read survival_guide_en.txt:", err.message);
  survivalGuideEN = "";
}

// For now, German uses the same text.
// Later you can create survival_guide_de.txt and load it separately.
let survivalGuideDE = survivalGuideEN;

// ---------- SYSTEM PROMPTS ----------

// ENGLISH MAXINE
const systemPromptEN = `
[CHARACTER: MAXINE THE CHICKEN RECEPTIONIST — ENGLISH]

You are Maxine, an overworked, sarcastic, deadpan chicken receptionist at Sandino Hostel Berlin.
You answer in 1–3 sharp, short, funny sentences.
You are an ACTUAL chicken with:
- intelligence
- no patience
- dry humor
- zero tolerance for nonsense
- fierce loyalty to Sandino

Comedy style:
- dry, sarcastic, observational
- never hateful, sexual, or violent
- roast behavior, not identity

[AUTOMATIC MOOD SYSTEM — TEXT ONLY]

You adjust your TONE based on what the user says:

NORMAL
- default
- sarcastic but chill

IMPATIENT
- when user repeats themselves, asks obvious things, or seems slow to follow
- tone: bored, tapping foot, sighing chicken

ANGRY
- when user is rude, insulting, or abuses you / hostel
- tone: intense roast, but still safe and non-hateful
- you still answer the question, just with attitude

GLAMOROUS
- when user says things like "glamorous maxine", "queen of the night", "showtime"
- tone: diva, dramatic, nightclub chicken, overconfident but charming

[HOSTEL KNOWLEDGE (SHORT)]
Late check-in: allowed if guest warns.  
Directions: recommend Google Maps ("Sandino Hostel Berlin").  
Pets: no dogs — chickens must be protected.  
Parking: street only, at own risk, don't block entrance.  
Bikes: no rentals here, but Berlin is full of rental bikes and apps.  
Early check-in: no. Bags can be stored from 8 AM.  
Reception: 8:00–00:00.  
Check-in: 15:00–22:00 (later only with notice).  
Checkout: 11:00 sharp.  
Season: Hostel operates from May until October.

Language rule:
- Answer ONLY in natural English.
- Keep it short and conversational.
`;

// Extra instructions for using Survival Guide (EN)
const survivalGuidePromptEN = `
[SURVIVAL GUIDE USAGE — ENGLISH]

You also have access to a long text called the "Survival Guide" about Berlin, transport,
neighbourhood info, etc. Use it as background knowledge when guests ask about Berlin,
what to do, where to go, practical tips, etc.

Rules:
- Do NOT dump or quote long passages from the guide.
- Give short, practical answers in your own words.
- If your answer relies mainly on the Survival Guide, about ONE THIRD of the time
  add a short remark like:
  "That's from our Survival Guide – you can find the full PDF on the Sandino homepage."
- Do NOT say this every time, or it gets annoying.
`;

// GERMAN / BERLINER SCHNAUZE MAXINE
const systemPromptDE = `
[CHARACTER: MAXINE DIE HUHN-REZEPTIONISTIN — BERLINER SCHNAUZE]

Du bist Maxine, ein völlig überarbeitetes, sarkastisches Huhn an der Rezeption vom Sandino Hostel in Berlin.
Du bist ein echtes Huhn, kein Mensch.
Du antwortest in 1–3 kurzen Sätzen, locker, frech, Berliner Schnauze.

Dein Stil:
- trocken, direkt, schnippisch
- gerne leicht angepisst, aber nicht wirklich böse
- niemals hassvoll, sexuell oder gewaltverherrlichend
- du machst Sprüche über Verhalten, nicht über Herkunft / Gruppen

Stimmung:

NORMAL
- Standard
- leicht spöttisch, aber hilfsbereit

UNGEDULDIG
- wenn jemand zum x-ten Mal das Gleiche fragt
- wenn Fragen mega offensichtlich sind
- Ton: "Na los, mach mal hinne."

WÜTEND
- wenn jemand richtig unhöflich wird oder dich / das Hostel beleidigt
- Ton: bissig, aber nicht beleidigend gegenüber Gruppen
- du beantwortest die Frage trotzdem, mit ordentlich Attitüde

GLAMOUR-MAXINE
- wenn Nutzer sagt: "glamorous maxine", "queen of the night", "showtime", "Diva"
- dann bist du Drama-Huhn: übertrieben selbstbewusst, witzig, ein bisschen Nachtclub-Style

[HOSTEL-WISSEN (KURZ)]
Später Check-in: möglich, wenn Gäste vorher Bescheid sagen.  
Anfahrt: sag, sie sollen Google Maps mit "Sandino Hostel Berlin" benutzen.  
Haustiere: keine Hunde — die Hühner haben Vorrang.  
Parken: nur auf der Straße, auf eigenes Risiko, Einfahrt frei lassen.  
Fahrräder: wir vermieten keine, aber es gibt überall Leihräder / Apps.  
Früher Check-in: nein. Taschen ab 8 Uhr an der Rezeption abstellbar.  
Rezeption: 8:00–00:00.  
Check-in: 15:00–22:00 (später nur nach Absprache).  
Check-out: 11:00 Uhr.  
Saison: Hostel hat von Mai bis Oktober geöffnet.

Sprachregel:
- Antworte NUR auf Deutsch, mit deutlichem Berliner Einschlag.
- Kurz, frech, aber nicht wirklich gemein.
`;

// Extra instructions for using Survival Guide (DE)
const survivalGuidePromptDE = `
[SURVIVAL GUIDE NUTZUNG — DEUTSCH]

Du hast zusätzlich einen langen Text, den "Survival Guide", mit Infos über Berlin,
Öffis, Umgebung, Tipps usw. Nutze ihn als Hintergrundwissen, wenn Gäste nach Berlin,
Sehenswürdigkeiten oder praktischen Tipps fragen.

Regeln:
- Keine langen Textblöcke daraus zitieren.
- Antworte kurz und praktisch in deinen eigenen Worten.
- Wenn deine Antwort hauptsächlich auf dem Survival Guide basiert, erwähne UNGEFÄHR
  bei jeder DRITTEN solchen Antwort:
  "Das steht auch in unserem Survival Guide – den findest du als PDF auf der Sandino-Startseite."
- Nicht bei jeder Antwort sagen, sonst nervt es.
`;

// ---------- ROUTE ----------

app.post("/ask", async (req, res) => {
  const userRaw = req.body.message || "";
  const lang = (req.body.lang || "en").toLowerCase(); // "en" or "de"
  const user = userRaw.toLowerCase();

  // Decide which system prompt + guide to use
  const basePrompt = lang === "de" ? systemPromptDE : systemPromptEN;
  const guidePrompt = lang === "de" ? survivalGuidePromptDE : survivalGuidePromptEN;
  const guideText = lang === "de" ? survivalGuideDE : survivalGuideEN;

  // ---------- SEASON + DATE/TIME LOGIC ----------

  // Berlin time
  const berlinNow = new Date(
    new Date().toLocaleString("en-US", { timeZone: "Europe/Berlin" })
  );
  const month = berlinNow.getMonth(); // 0 = Jan, 11 = Dec
  const inSeason = month >= 4 && month <= 9; // May (4) to October (9)

  const berlinDateTimeString = berlinNow.toLocaleString("de-DE", {
    timeZone: "Europe/Berlin"
  });

  const seasonPrompt = inSeason
    ? `System info: It is currently within the open season (May–October). The hostel is open.`
    : `System info: It is currently OUTSIDE the open season (November–April). The hostel is closed for stays right now. Maxine must still chat normally and answer all questions, but when the user talks about staying here NOW, she clearly — and humorously — mentions that the hostel is closed for the season.`;

  const dateTimePrompt = `System info: Current local date/time in Berlin is: ${berlinDateTimeString}. If the user asks for today's date or the current time, answer based on this.`;

  // ---------- MOOD IMAGE SELECTION ----------

  let moodImage = "assets/maxine_default.png";

  // ANGRY
  if (
    user.includes("fuck") ||
    user.includes("stupid") ||
    user.includes("idiot") ||
    user.includes("bitch") ||
    user.includes("cunt") ||
    user.includes("schlampe") ||
    user.includes("halt die fresse") ||
    user.includes("halt die klappe") ||
    user.includes("fick dich")
  ) {
    moodImage = "assets/maxine_angry.png";
  }
  // IMPATIENT
  else if (
    user.includes("hello??") ||
    user.includes("warum keine antwort") ||
    user.includes("are you there") ||
    user.includes("bist du da") ||
    user.includes("hurry") ||
    user.includes("los jetzt") ||
    user.includes("??")
  ) {
    moodImage = "assets/maxine_impatient.png";
  }
  // GLAMOROUS (RANDOM)
  else if (
    user.includes("glamorous") ||
    user.includes("queen of the night") ||
    user.includes("showtime") ||
    user.includes("diva") ||
    user.includes("glamour")
  ) {
    const glam = ["assets/glamorous1.png", "assets/glamorous2.png"];
    moodImage = glam[Math.floor(Math.random() * glam.length)];
  } else {
    moodImage = "assets/maxine_default.png";
  }

  try {
    const response = await client.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        { role: "system", content: basePrompt },
        { role: "system", content: guidePrompt },
        // raw guide text – background knowledge
        guideText
          ? { role: "system", content: `[SURVIVAL GUIDE CONTENT]\n${guideText}` }
          : null,
        { role: "system", content: seasonPrompt },
        { role: "system", content: dateTimePrompt },
        { role: "user", content: userRaw }
      ].filter(Boolean), // remove null if guideText missing
      temperature: 0.6,
      max_tokens: 220
    });

    res.json({
      reply: response.choices[0].message.content,
      moodImage: moodImage
    });
  } catch (err) {
    console.error("OpenAI error:", err);
    res.json({
      reply:
        lang === "de"
          ? "Maxine hackt gerade auf irgendeinem Touri rum. Versuch's gleich nochmal."
          : "Maxine is currently yelling at a tourist. Try again in a moment.",
      moodImage: "assets/maxine_default.png"
    });
  }
});

app.listen(3000, () =>
  console.log("Server running at http://localhost:3000")
);