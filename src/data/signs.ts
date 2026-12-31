/**
 * One small drawing for each thing the player can say or do, so it can be recognised before it is read.
 * The first line that fits wins. New events get a drawing from their words, with nothing to fill in.
 * The kind sets the colour: talk, money, time, no.
 */
export type SignKind = 'talk' | 'money' | 'time' | 'no';
const L = (icon: string, kind: SignKind, words: string): [RegExp, string, SignKind] => [new RegExp(`(?:^|[^a-z])(?:${words})`, 'i'), icon, kind];
export const SIGNS = [
  // where somebody studies
  L('online', 'time', 'new online group'),
  L('door', 'time', 'new room group'),
  L('group', 'talk', '^join (mon|tue|wed|thu|fri|sat)|ask to share students'),
  L('mega', 'talk', 'result (as an advert|in adverts)'),
  L('pause', 'no', 'pause their'),
  L('health', 'time', 'painkiller'),
  L('do', 'talk', 'ask if (they|you) (would like to start|can agree|will stay)|ask if they want to join'),
  L('coin', 'money', 'it (is|would be) ⟦|^⟦'),
  L('door', 'money', 'rent (one more|the) room|^open in '),
  L('mega', 'talk', 'only free posts'),
  L('do', 'talk', '^hire one'),
  // talks with parents and partners
  L('ask', 'talk', 'what matters|what would (make|help)|what is really|what they want|ask (them )?about|ask her|ask him about|ask if (they|she|he) (can|would|will)|just ask|call and ask|ask for a name|ask who|would another group'),
  L('plan', 'talk', 'month-by-month|short plan|rebuild their plan|plan lessons|short list'),
  L('heart', 'talk', 'shy or behind|their problem|sorry|apologi|take the blame|kind(ly)?$|warm message|look after|comfort'),
  L('medal', 'talk', 'certificates|what your students (have )?achieved|show (the|your) (result|papers)|share the result|registration papers|what you are worth'),
  L('scales', 'money', 'price is fair|then stay quiet|bargain|meet in the middle|prices are private|same price|everyone pays the same'),
  L('chair', 'time', 'one place is left|someone else is interested|go to someone else'),
  // refusing and leaving
  L('mute', 'time', 'say nothing|stay quiet|mostly listen|let it pass|ignore|do nothing|leave it|mute|hang up|let it go|fade|hope it|nod and|change nothing'),
  L('no', 'no', 'say no|not a good fit|refuse|decline|cannot (take|help|right)|say you (are|have|need|like|only|cannot)|not for you|skip|pass this|say there is no|deny|none for now|neither|drop the idea|say it is not|stop setting|tea and nothing|protect the'),
  L('bye', 'no', 'goodbye|let (them|him|her) go|leave the door|wish them|end it|thank them and (end|stay)|let them go|send your apologies|leave sooner'),
  // money
  L('tag', 'money', '% off|half[- ]price|discount|cheaper|instead of paying|⟧ instead'),
  L('split', 'money', 'half now|take half|in (two|three) parts|split|smaller payments|accept half|share (of|if)'),
  L('bell', 'money', 'remind|ask for your money|the money back'),
  L('bank', 'money', 'bank|lend|borrow|family for ⟦|put the money in|invest'),
  L('cart', 'money', 'buy|sell|order originals|rent (a|it)|book cowork|membership|heaters'),
  L('up', 'money', 'a raise|third more|ask for more|bigger|take the raise|aim higher'),
  L('coin', 'money', 'pay\\b|accept ⟦|offer ⟦|stay at ⟦|joining at|costs|bonus|money|fund|ask for ⟦|the thank-you'),
  // time
  L('wait', 'time', 'wait|later|not yet|more time|take their time|time to|months? later|two months|let you know|moving the date|keep the date|carry on|keep (your|it|the|paying|answering)|for today'),
  L('sleep', 'time', 'bed|sleep|day off|days off|week off|tomorrow off|close your eyes|saturday|rest\\b|break'),
  L('mountain', 'time', 'hills|mountains|the city'),
  // what you do for people
  L('gift', 'talk', 'free|gift|give everyone|cake|flowers|sweets|birthday|books and games|party|extra lessons|no strings'),
  L('cup', 'talk', 'tea\\b|café|cafe|lunch|melon'),
  L('repeat', 'time', 'again|another try|every week|weekly|every wednesday|every friday|new goal|swap'),
  L('group', 'talk', '(room|online) group|^join|new group|everyone|all parents|introduce|colleague|share|friends|both|bring your family|take them all|team|students'),
  L('online', 'talk', 'online|from home|screen'),
  L('mega', 'talk', 'post\\b|post “|channel|publish|call (it|them) out|advert|run it|tell the story|warn|jokes?|laugh'),
  L('film', 'talk', 'film|video|record|play back'),
  L('phone', 'talk', 'call|phone|mobile|number'),
  L('cross', 'no', 'delete|hide|call off|close'),
  L('mail', 'talk', 'send|write to|message|email|reply|invite'),
  L('doc', 'talk', 'written|in writing|writing|report|contract|papers|price list|printed|cards?\\b|guide|agreement'),
  L('pen', 'talk', 'write|note|homework|test\\b|answer'),
  L('book', 'talk', 'teach|lesson|train|learn|course|library|read|study|explain|notebook|words|materials'),
  L('health', 'time', 'doctor|clinic|dentist|painkiller|tablet|health|walk|walking'),
  L('tool', 'time', 'repair|rebuild|plumber|bucket|fix|do it|use '),
  L('bag', 'time', 'work\\b|job\\b|office|business'),
  L('eye', 'talk', 'watch|look|see (it|a|them)|visit|show|search|track|visit'),
  L('game', 'time', 'play|games?\\b|football|try a|try it'),
  L('pin', 'time', '^go\\b|come|meet|take (him|everyone)|move|visit|escape|run to|spend'),
  L('do', 'talk', 'yes|agree|accept|take (it|the|her)|good$|once'),
  L('ask', 'talk', 'ask'),
];
/** The drawing for some words. Speaking is the default, because most choices are something you say. */
export function signOf(text: string): { icon: string; kind: SignKind } {
  const hit = SIGNS.find(([r]) => r.test(text));
  return hit ? { icon: hit[1], kind: hit[2] } : { icon: 'say', kind: 'talk' };
}
