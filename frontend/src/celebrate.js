// Words that deserve confetti. Matches typos ("brithday") and Tamil/Tanglish greetings.
const WORDS = /(h+a+p+y+\s*(b+\w{0,3}d+a*y+|bday|anniversary|diwali|pongal|new\s*year)|b+\W?day\b|congrat|mubarak|pirandha\s*naal|piranthanaal|vaazhthu|vazhthu|valthu|\bwow\b.*\bparty|பிறந்தநாள்|வாழ்த்து|🎂|🎉|🥳)/i;
export const isCelebration = (text) => typeof text === 'string' && text.length < 300 && WORDS.test(text);
