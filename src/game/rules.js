// Базовые правила Трыньки, согласованные в диалоге.
export const SUITS = ['♠', '♥', '♦', '♣']
export const RANKS = ['7', '8', '9', '10', 'J', 'Q', 'K', 'A']
export const rankValue = rank => ({'7':7,'8':8,'9':9,'10':10,J:10,Q:10,K:10,A:11}[rank] ?? 0)
export const createDeck = () => SUITS.flatMap(suit => RANKS.map(rank => ({rank,suit,id:`${rank}${suit}`})))
const isSevenOfSpades = c => c.rank === '7' && c.suit === '♠'

// Важное: 7♠ — джокер. Для каждой возможной подстановки проверяем
// сумму двух/трёх карт одной масти и три одинаковых достоинства.
// Если комбинации нет — берём старшую карту.
export function evaluateHand(cards) {
  if (!cards || cards.length !== 3) return {score:0, label:'Нет карт'}
  const jokerIndex = cards.findIndex(isSevenOfSpades)
  const candidates = []
  const addCandidate = (score,label,priority=0) => candidates.push({score,label,priority})
  const evaluate = hand => {
    const values = hand.map(c => rankValue(c.rank))
    const counts = new Map()
    hand.forEach(c => counts.set(c.rank,(counts.get(c.rank)||0)+1))
    if (hand.every(c => c.rank === '7')) addCandidate(34,'Три семёрки',100)
    // Три одинаковых достоинства: три туза = 33, три картинки = 30 и т.д.
    if (new Set(hand.map(c=>c.rank)).size === 1) addCandidate(values.reduce((a,b)=>a+b,0),'Три одинаковые',90)
    // Любые две или три карты одной масти.
    for (const suit of SUITS) {
      const suited = hand.filter(c=>c.suit===suit)
      if (suited.length >= 2) addCandidate(suited.reduce((s,c)=>s+rankValue(c.rank),0), suited.length===3?'Три одной масти':'Две одной масти',70+suited.length)
    }
    addCandidate(Math.max(...values),'Старшая карта',1)
  }
  if (jokerIndex < 0) evaluate(cards)
  else {
    const others = cards.filter((_,i)=>i!==jokerIndex)
    // Джокер может стать любой картой, включая ранг и масть, нужные для лучшей комбинации.
    for (const suit of SUITS) for (const rank of RANKS) {
      const replacement = {rank,suit,id:'JOKER'}
      evaluate([...others,replacement])
    }
  }
  candidates.sort((a,b)=>b.score-a.score || b.priority-a.priority)
  return candidates[0]
}
export function makeDemoHand() {
  const deck=createDeck()
  const hand=[]
  while(hand.length<3){const i=Math.floor(Math.random()*deck.length);hand.push(deck.splice(i,1)[0])}
  return hand
}