/** Starter lessons deliberately use short, useful utterances rather than isolated words.
 * Existing palace storage, pin placement and review scheduling remain unchanged.
 */
export type Lesson = { name: string; locale: string; rows: [answer: string, meaning: string, mnemonic: string][] };

export const LANGUAGES: Lesson[] = [
  { name: "Spanish · First conversations", locale: "es-MX", rows: [
    ["Buenos días", "Good morning", "Steam from the coffee forms a bright morning sun with a greeting."],
    ["¿Cómo estás?", "How are you? (informal)", "The lamp leans toward a friend and asks how they feel."],
    ["Mucho gusto", "Nice to meet you", "On the TV two strangers shake hands with enormous smiles."],
    ["¿De dónde eres?", "Where are you from? (informal)", "A globe spins on the record player and stops at your hometown."],
    ["No entiendo", "I don't understand", "The bookshelf is full of upside-down books; you shrug."],
    ["¿Puedes repetir?", "Can you repeat that? (informal)", "The balcony doors echo the same words twice."],
    ["¿Cuánto cuesta?", "How much does it cost?", "A giant price tag grows out of the geranium pot."],
    ["Hasta luego", "See you later", "The folding chair waves goodbye and points to its watch."],
  ]},
  { name: "Russian · First conversations", locale: "ru-RU", rows: [
    ["Здравствуйте", "Hello (polite)", "A formal guest bows beside the steaming coffee."],
    ["Как дела?", "How are things?", "The lamp holds up a tiny report card asking how life is going."],
    ["Очень приятно", "Nice to meet you", "The TV hosts a warm, smiling introduction."],
    ["Откуда вы?", "Where are you from? (polite)", "The record player spins a map with a red dot at your birthplace."],
    ["Я не понимаю", "I don't understand", "The books on the shelf turn into confusing symbols."],
    ["Повторите, пожалуйста", "Please repeat that (polite)", "The glass doors repeat your guest's words with a visible echo."],
    ["Сколько стоит?", "How much does it cost?", "A shopkeeper hangs a price sign on each flower."],
    ["До свидания", "Goodbye (polite)", "The folding chair closes itself and gives a farewell bow."],
  ]},
  { name: "Mandarin · First conversations", locale: "zh-CN", rows: [
    ["早上好", "Good morning", "The coffee steam forms the rising sun. Pinyin: zǎoshang hǎo."],
    ["你好吗？", "How are you?", "The lamp asks a visitor how they're doing. Pinyin: nǐ hǎo ma."],
    ["很高兴认识你", "Nice to meet you", "Two people shake hands on the TV. Pinyin: hěn gāoxìng rènshi nǐ."],
    ["你是哪国人？", "Which country are you from?", "A globe turns on the record player. Pinyin: nǐ shì nǎ guó rén."],
    ["我不懂", "I don't understand", "The bookshelf becomes a puzzle you cannot solve. Pinyin: wǒ bù dǒng."],
    ["请再说一遍", "Please say it again", "The balcony doors echo a sentence once more. Pinyin: qǐng zài shuō yí biàn."],
    ["多少钱？", "How much does it cost?", "Coins pour into the flower pot. Pinyin: duōshao qián."],
    ["再见", "Goodbye", "The folding chair waves until it disappears. Pinyin: zàijiàn."],
  ]},
  { name: "Italian · First conversations", locale: "it-IT", rows: [
    ["Buongiorno", "Good morning", "An espresso cup greets the sunrise."],
    ["Come stai?", "How are you? (informal)", "The brass lamp turns toward a friend and asks how they're doing."],
    ["Piacere", "Nice to meet you", "Two delighted guests meet on the TV."],
    ["Di dove sei?", "Where are you from? (informal)", "A map spins on the record player."],
    ["Non capisco", "I don't understand", "The books become a baffling maze of words."],
    ["Puoi ripetere?", "Can you repeat that? (informal)", "Your question bounces off the balcony glass twice."],
    ["Quanto costa?", "How much does it cost?", "The geraniums wear price tags."],
    ["A presto", "See you soon", "The chair folds itself and promises to return shortly."],
  ]},
  { name: "French · First conversations", locale: "fr-FR", rows: [
    ["Bonjour", "Hello / good day", "A little sun rises out of the French press."],
    ["Comment allez-vous ?", "How are you? (polite)", "The lamp bows politely to a guest."],
    ["Ravi de vous rencontrer", "Nice to meet you (male speaker, polite)", "A delighted host shakes hands on the TV."],
    ["Vous venez d'où ?", "Where are you from? (polite)", "The record player spins a map of the world."],
    ["Je ne comprends pas", "I don't understand", "The books become unreadable puzzles."],
    ["Pouvez-vous répéter ?", "Can you repeat that? (polite)", "The glass doors echo the sentence a second time."],
    ["Combien ça coûte ?", "How much does it cost?", "A price tag hangs from the geranium."],
    ["À bientôt", "See you soon", "The chair waves and points to a clock."],
  ]},
  { name: "Persian · First conversations", locale: "fa-IR", rows: [
    ["صبح بخیر", "Good morning", "Morning light shines through the coffee steam."],
    ["حال شما چطوره؟", "How are you? (polite conversational)", "The lamp asks a visitor how they're feeling."],
    ["از آشنایی با شما خوشوقتم", "Nice to meet you (polite)", "Two smiling strangers meet on the TV."],
    ["اهل کجا هستید؟", "Where are you from? (polite)", "A map of the world spins on the record player."],
    ["متوجه نمی‌شم", "I don't understand (conversational)", "The bookshelf turns into a confusing jumble."],
    ["لطفاً دوباره بگید", "Please say it again (polite conversational)", "The balcony doors echo a phrase twice."],
    ["قیمتش چنده؟", "How much does it cost? (conversational)", "The flowers grow giant price tags."],
    ["خداحافظ", "Goodbye", "The folding chair waves as it folds away."],
  ]},
];

export const lessonFor = (name: string) => LANGUAGES.find((lesson) => lesson.name === name);

/** Exact lexical recall: ignore punctuation and case, not meaningful accents or letters.
 * Persian keyboard variants and spacing are normalized; Mandarin does not require spaces.
 * Alternative correct translations can be self-marked.
 */
export function checkPhrase(typed: string, answer: string, locale: string): boolean | null {
  const normalize = (value: string) => {
    let normalized = value.normalize("NFC").toLocaleLowerCase(locale)
      .replace(/[\p{P}\p{S}]/gu, " ").replace(/\s+/gu, " ").trim();
    if (locale === "fa-IR") normalized = normalized.replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/[\p{M}\s\u200c\u200d\u0640]/gu, "");
    if (locale === "zh-CN") normalized = normalized.replace(/\s/g, "");
    return normalized;
  };
  const input = normalize(typed);
  return input ? input === normalize(answer) : null;
}
