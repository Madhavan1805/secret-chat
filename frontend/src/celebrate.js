// Words that deserve a little show. Matches typos ("brithday") and Tamil/Tanglish greetings.
//   fireworks: New Year, Diwali, Pongal      hearts: I love you, miss you      confetti: birthday, congrats, anniversary
import { confetti } from './confetti';
import { rainAll } from './fx';
import { fireworks } from './fx2';

const FIREWORKS = /(h+a+p+y+\s*(new\s*year|diwali|deepavali|pongal|20\d\d)|new\s*year\s*(wish|vazhthu)|deepavali|diwali|pongal\s*(vazhthu|wish)|தீபாவளி|பொங்கல்|புத்தாண்டு|🎆)/i;
const HEARTS = /(i\s*love\s*(you|u)\b|love\s*(you|u)\b|luv\s*(you|u)\b|miss\s*(you|u)\b|love\s*panren|love\s*pannuren|kadhalikiren|காதலிக்கிறேன்|நான் உன்னை நேசிக்கிறேன்)/i;
const HEART_ONLY = /^[\s❤️💕💖💗💘😘😍🥰♥️💞]{1,12}$/u;
const CONFETTI = /(h+a+p+y+\s*(b+\w{0,5}d+a*y+|bday|anniversary)|b+\W?day\b|congrat|mubarak|pirandha\s*naal|piranthanaal|vaazhthu|vazhthu|valthu|பிறந்தநாள்|வாழ்த்து|🎂|🎉|🥳)/i;

export function celebrationKind(text) {
  if (typeof text !== 'string' || text.length > 300) return null;
  if (FIREWORKS.test(text)) return 'fireworks';
  if (HEARTS.test(text) || HEART_ONLY.test(text)) return 'hearts';
  if (CONFETTI.test(text)) return 'confetti';
  return null;
}
export const isCelebration = (text) => celebrationKind(text) !== null;

export function playCelebration(kind) {
  if (kind === 'fireworks') fireworks();
  else if (kind === 'hearts') rainAll('💗', 34);
  else if (kind === 'confetti') confetti();
}
