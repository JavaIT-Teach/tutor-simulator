import type { EventDef, Fx, Outcome } from './events';
const K = 1000;
const cash = (amount: number, note: string): Fx => ({ op: 'cash', amount: amount * K, note });
const me = (key: 'energy' | 'health' | 'family' | 'skill', by: number): Fx => ({ op: 'me', key, by });
const ask = (min: number, max: number, trust: number, source: string): Fx => ({ op: 'enquiry', min, max, trust, source });
const next = (event: string, min: number, max: number): Fx => ({ op: 'later', event, min, max });
const biz = (key: 'reputation' | 'audience' | 'curriculum', by: number): Fx => ({ op: 'business', key, by });
const out = (text: string, ...fx: Fx[]): Outcome => ({ text, fx });
const win = (text: string, ...fx: Fx[]): Outcome => ({ text, fx, tone: 'good' });
const bad = (text: string, ...fx: Fx[]): Outcome => ({ text, fx, tone: 'bad' });

/**
 * City life: challenges that can come at any point, also before the first student.
 * Every amount and chance is a GUESS, and every person is invented.
 */
export const LIFE_EVENTS: EventDef[] = [
  {
    id: 'scam_call', dept: 'money', title: 'A call from “the bank”', weight: 12, cooldown: 900, body: 'Someone is trying to empty your card, a calm voice says. They need the code you just received.', why: 'Scam calls go around the whole city.',
    choices: [
      { id: 'hang', label: 'Hang up and call the bank yourself', ok: out('The bank knows nothing about it. You change your PIN anyway.', me('energy', -1)) },
      { id: 'keep', label: 'Keep them talking', ok: out('Twenty minutes of spelling your name wrong. It becomes a good listening exercise.', me('energy', -3), biz('curriculum', 3)) },
      { id: 'warn', label: 'Record it and warn your channel', ok: out('The post is shared more than anything you ever wrote about grammar.', biz('audience', 25)) },
    ],
  },
  {
    id: 'found_wallet', dept: 'life', title: 'A wallet on the metro seat', weight: 11, once: true, body: 'Cash, a student card, no phone number. The doors are closing.', why: 'You take the metro most days.',
    choices: [
      { id: 'search', label: 'Track down the owner', hint: 'Takes time and energy', ok: out('It takes an evening. A shy girl cries with relief and asks what you do for a living.', me('energy', -4), next('wallet_returns', 40, 160)) },
      { id: 'desk', label: 'Hand it to the station desk', ok: out('The officer writes it down slowly, in beautiful handwriting.') },
      { id: 'leave', label: 'Leave it where it is', ok: out('You think about it for three stations.', me('family', -1)) },
    ],
  },
  {
    id: 'wallet_returns', dept: 'market', followUp: true, weight: 0, title: 'The girl with the wallet', body: 'Her father runs a printing shop. He has heard the story many times and would like to do something for you.', why: 'You returned her wallet.',
    choices: [
      { id: 'print', label: 'Ask for printed workbooks', ok: win('Two hundred pages, good paper, your name on the cover.', biz('curriculum', 10)) },
      { id: 'word', label: 'Ask him to mention you to customers', ok: win('He puts your card next to the till.', ask(5, 30, 14, 'The printing shop'), ask(20, 70, 12, 'The printing shop')) },
      { id: 'tea', label: 'Say tea is enough', ok: out('It is very good tea. He remembers people who ask for nothing.', me('energy', 3), { op: 'standing', by: 2 }) },
    ],
  },
  {
    id: 'dark_block', dept: 'space', title: 'No light, no internet', weight: 12, cooldown: 260, body: 'The whole block is dark. It may be an hour. It may be tomorrow.', why: 'Winter and summer both push the grid hard.',
    choices: [
      { id: 'cafe', label: 'Work from a café with a generator', ok: out('Half the neighbourhood had the same idea.', cash(-90, 'Café with a generator')) },
      { id: 'candle', label: 'Plan lessons on paper, by candle', ok: out('No notifications. You do your best thinking in months.', biz('curriculum', 4), me('energy', -1)) },
      { id: 'sleep', label: 'Go to bed at eight', ok: out('You wake up at five, new.', me('energy', 6), me('health', 2)) },
    ],
  },
  {
    id: 'ai_app', dept: 'market', title: '“Why pay a teacher?”', weight: 13, cooldown: 420, body: 'An app promises fluent English in 30 days for the price of a lunch. Everyone sends you the advert.', why: 'New apps come out every month.',
    choices: [
      { id: 'test', label: 'Use it yourself for a week', ok: out('It is good at some things. You start using it for homework and stop worrying.', me('energy', -3), me('skill', 1.5), biz('curriculum', 3)) },
      { id: 'debate', label: 'Post an honest comparison', chance: { base: 0.6, mods: [{ metric: 'skill', per: 0.008, from: 55, label: 'Your teaching skill' }] }, ok: win('Fair, funny and short. People argue under it for days.', biz('audience', 30), biz('reputation', 1)), fail: out('It reads like fear. Someone comments: “OK, teacher.”', biz('reputation', -1)) },
      { id: 'ignore', label: 'Ignore it', ok: out('Next month there is a new app.') },
    ],
  },
  {
    id: 'classmate_idea', dept: 'money', title: 'A classmate has a sure thing', weight: 10, once: true, body: 'Phone covers from abroad. He needs {m:3000000} for one month and will return double.', quote: 'Brother, have I ever let you down?', why: 'He heard that you want to start something of your own.',
    choices: [
      { id: 'invest', label: 'Put the money in', chance: { base: 0.3, mods: [] }, ok: win('He actually does it. You count it twice.', cash(-3000, 'Phone cover business'), cash(4800, 'Phone cover business pays back')), fail: bad('The covers fit a phone nobody owns. He stops answering for a while.', cash(-3000, 'Phone cover business'), next('classmate_back', 90, 240)) },
      { id: 'small', label: 'Lend a little you can lose', ok: out('He is quiet for a second, then hugs you.', cash(-400, 'Loan to a classmate'), next('classmate_back', 60, 200)) },
      { id: 'no', label: 'Say no, and mean it', ok: out('He tells you about the idea for another hour anyway.', me('energy', -1)) },
    ],
  },
  {
    id: 'classmate_back', dept: 'money', followUp: true, weight: 0, title: 'The classmate is back', body: 'New jacket, same smile. He has not forgotten. He manages a call center now, and forty people there need English.', why: 'You trusted him with money once.',
    choices: [
      { id: 'meet', label: 'Ask him to introduce you', ok: win('He walks you past every desk like a celebrity.', { op: 'contact', kind: 'company', stance: 18 }) },
      { id: 'money', label: 'Ask for your money', ok: out('He pays part of it on the spot. The rest is “coming”.', cash(350, 'A classmate pays you back')) },
      { id: 'laugh', label: 'Laugh and let it go', ok: out('You talk until the café closes.', me('energy', 4), me('family', 2)) },
    ],
  },
  {
    id: 'examiner', dept: 'teaching', title: 'An exam center needs examiners', weight: 10, once: true, body: 'Two weekends of training, then paid test days. It looks very good on a wall.', when: [['skill', '>=', 54]], why: 'Someone gave them your name.',
    choices: [
      { id: 'train', label: 'Do the training', chance: { base: 0.6, mods: [{ metric: 'skill', per: 0.01, from: 55, label: 'Your teaching skill' }, { metric: 'energy', per: 0.004, from: 60, label: 'Your energy' }] }, ok: win('You pass. You will never hear a student answer the same way again.', me('skill', 4), biz('reputation', 3), me('energy', -8)), fail: out('You miss the standard by one mark. You learned more than you expected.', me('skill', 2), me('energy', -8)) },
      { id: 'later', label: 'Ask to join next season', ok: out('They keep your name on the list.', next('examiner_again', 150, 260)) },
      { id: 'no', label: 'Say it is not for you', ok: out('You like teaching people, not scoring them.') },
    ],
  },
  {
    id: 'examiner_again', dept: 'teaching', followUp: true, weight: 0, title: 'The exam center remembers', body: 'A new season, a new group of examiners. There is one place left and it is yours if you want it.', why: 'You asked them to keep your name.',
    choices: [
      { id: 'yes', label: 'Take the place', ok: win('Two hard weekends. A certificate you did not have to argue for.', me('skill', 4), biz('reputation', 3), me('energy', -8)) },
      { id: 'pass', label: 'Give the place to a colleague', ok: out('They are speechless. Teachers talk to each other.', { op: 'contact', kind: 'tutor', stance: 14 }) },
    ],
  },
  {
    id: 'foreigner_lost', dept: 'life', title: 'Two tourists and a wrong bazaar', weight: 9, cooldown: 700, body: 'They wanted Chorsu. They are holding a map of Samarkand.', why: 'You speak English and look kind.',
    choices: [
      { id: 'guide', label: 'Spend the afternoon with them', ok: out('Plov, blue domes, a hundred photos. One of them trains teachers in Dublin.', me('energy', 3), next('dublin', 60, 200)) },
      { id: 'point', label: 'Put them on the right metro', ok: out('“You are an angel,” they say, and get on the wrong one.') },
      { id: 'film', label: 'Film a short lesson with them', chance: { base: 0.6, mods: [] }, ok: win('“How Tashkent people really give directions.” It travels.', biz('audience', 35)), fail: out('Wind, traffic and a man selling corn. Nothing to use.') },
    ],
  },
  {
    id: 'dublin', dept: 'teaching', followUp: true, weight: 0, title: 'A letter from Dublin', body: 'The tourist you showed around runs a free online course for teachers. There is a seat for you.', why: 'You gave two strangers an afternoon.',
    choices: [
      { id: 'join', label: 'Join, three evenings a week', ok: win('Tiring and brilliant. Your lessons change by the second week.', { op: 'commit', label: 'Course with Dublin', hours: 5, days: 28, weeklyPay: 0 }, me('skill', 5)) },
      { id: 'talk', label: 'Ask them to visit one of your lessons online', ok: out('A real Irish accent appears on the wall. The room goes silent, then wild.', { op: 'everyone', satisfaction: 3, factor: 'A guest from Dublin' }, biz('reputation', 1)) },
      { id: 'thanks', label: 'Thank them and stay friends', ok: out('Postcards begin to arrive.', me('family', 1)) },
    ],
  },
  {
    id: 'wrong_chat', dept: 'job', title: 'You sent it to the wrong chat', weight: 11, once: true, body: 'The joke about your manager is now in the staff group. Nine people have seen it.', when: [['employed', '>=', 1]], why: 'It was late and you were tired.',
    choices: [
      { id: 'own', label: 'Say sorry in the group', ok: out('A long silence. Then your manager sends a worse joke.', { op: 'goodwill', by: 3 }) },
      { id: 'delete', label: 'Delete it fast', chance: { base: 0.45, mods: [] }, ok: out('Nobody says anything. Ever.'), fail: bad('“Message deleted.” Now everyone is curious, and someone has a screenshot.', { op: 'goodwill', by: -9 }) },
      { id: 'double', label: 'Post three more jokes, about yourself', ok: out('You are funny now. That is not nothing.', { op: 'goodwill', by: 1 }, me('energy', 2)) },
    ],
  },
  {
    id: 'new_rule_work', dept: 'job', title: 'A camera in your classroom', weight: 10, once: true, body: 'From Monday every lesson at work is recorded “for quality”.', when: [['employed', '>=', 1]], why: 'Your workplace has a new director of quality.',
    choices: [
      { id: 'use', label: 'Ask for your recordings and study them', ok: out('Painful. You say “okay” four hundred times a day. Less now.', me('skill', 3), me('energy', -3)) },
      { id: 'speak', label: 'Speak up for the whole staff', chance: { base: 0.45, mods: [{ metric: 'goodwill', per: 0.01, from: 50, label: 'How your manager sees you' }] }, ok: win('They agree to record one lesson a month. The staff room claps.', { op: 'goodwill', by: 4 }, { op: 'contact', kind: 'tutor', stance: 8 }), fail: out('“Noted.” You are now somebody who speaks up.', { op: 'goodwill', by: -7 }) },
      { id: 'accept', label: 'Carry on as usual', ok: out('After a week you forget it is there.') },
    ],
  },
  {
    id: 'salary_late', dept: 'job', title: 'Your workplace is short of cash', weight: 9, once: true, body: 'This month’s salaries “may come in parts”. The coffee machine is gone.', when: [['employed', '>=', 1], ['daysIn', '>=', 40]], why: 'Two groups at work closed last month.',
    choices: [
      { id: 'press', label: 'Ask for your money in full', ok: out('You get it. The accountant sighs at you in the corridor.', { op: 'goodwill', by: -4 }) },
      { id: 'wait', label: 'Accept half now, half later', ok: out('The second half does come, with a handshake and a small bonus.', cash(300, 'Thank-you from work'), { op: 'goodwill', by: 7 }) },
      { id: 'help', label: 'Offer an idea to fill the groups', chance: { base: 0.5, mods: [{ metric: 'skill', per: 0.006, from: 55, label: 'Your teaching skill' }] }, ok: win('It works. You learn how to fill a group with somebody else’s money.', me('skill', 1), biz('curriculum', 5), { op: 'goodwill', by: 10 }), fail: out('A long meeting about your idea. Then another one.', me('energy', -5)) },
    ],
  },
  {
    id: 'guest_lecture', dept: 'teaching', title: 'Two hundred students, one microphone', weight: 9, once: true, body: 'A university asks you to speak about learning English alone. No fee, on Thursday.', when: [['daysIn', '>=', 30]], why: 'A lecturer cancelled, and somebody knew somebody.',
    choices: [
      { id: 'go', label: 'Go and speak', chance: { base: 0.6, mods: [{ metric: 'energy', per: 0.006, from: 60, label: 'Your energy' }] }, ok: win('They laugh where you hoped. A line forms afterwards.', me('energy', -5), biz('audience', 40), ask(3, 30, 10, 'A talk at the university')), fail: out('The microphone dies in minute four. You shout for forty more.', me('energy', -9), biz('audience', 12)) },
      { id: 'send', label: 'Recommend a colleague', ok: out('She is wonderful at it. She owes you one.', { op: 'contact', kind: 'tutor', stance: 12 }) },
      { id: 'no', label: 'Say you are busy', ok: out('You watch the stream. You would have been better.') },
    ],
  },
  {
    id: 'tooth', dept: 'life', title: 'That tooth again', weight: 11, cooldown: 800, body: 'It has been whispering for months. Tonight it is shouting.', why: 'You kept putting it off.',
    choices: [
      { id: 'fix', label: 'See a good dentist tomorrow', ok: out('One bad hour, then silence. Lovely silence.', cash(-900, 'Dentist'), me('health', 5)) },
      { id: 'cheap', label: 'Go to the cheap one round the corner', chance: { base: 0.6, mods: [] }, ok: out('Fast, rough and fine.', cash(-300, 'Dentist'), me('health', 3)), fail: bad('Wrong tooth.', cash(-300, 'Dentist'), me('health', -6), me('energy', -5)) },
      { id: 'pills', label: 'Take a painkiller and wait', ok: out('It goes quiet. It is not gone.', me('health', -4), next('tooth_two', 25, 80)) },
    ],
  },
  {
    id: 'tooth_two', dept: 'life', followUp: true, weight: 0, title: 'You cannot speak properly', body: 'Your face is the shape of a pear. Speaking is your job.', why: 'You waited with the tooth.',
    choices: [
      { id: 'now', label: 'Go straight to the clinic', ok: out('They look at you with respect and a drill.', cash(-1700, 'Emergency dentist'), { op: 'off', days: 2 }, me('health', 3)) },
      { id: 'write', label: 'Work in writing for a few days first', ok: out('You invent a silent lesson. People ask for it again. The clinic comes after that.', { op: 'off', days: 4 }, biz('curriculum', 5), me('health', -5)) },
    ],
  },
  {
    id: 'heat', dept: 'life', title: 'Forty-three degrees', weight: 34, cooldown: 330, body: 'The chilla. The asphalt is soft and nobody finishes a sentence.', when: [['month', '>=', 7], ['month', '<=', 7]], why: 'It is July in Tashkent.',
    choices: [
      { id: 'ac', label: 'Buy an air conditioner', ok: out('You become the most popular person in the building.', cash(-3800, 'Air conditioner'), me('energy', 8), me('family', 4)) },
      { id: 'hills', label: 'Escape to the hills for three days', ok: out('Cold river, warm bread, no signal.', { op: 'off', days: 3 }, cash(-500, 'Three days in the hills'), me('energy', 12), me('family', 6)) },
      { id: 'early', label: 'Shift your day to five in the morning', ok: out('The city belongs to you and the street sweepers.', me('energy', -2), me('health', 2)) },
    ],
  },
  {
    id: 'copied_notes', dept: 'market', title: 'Your worksheet, someone else’s logo', weight: 10, once: true, body: 'A big channel posted your grammar sheet. Even your spelling mistake is still in it.', when: [['daysIn', '>=', 25]], why: 'You share good material, and good material travels.',
    choices: [
      { id: 'write', label: 'Write to them politely', chance: { base: 0.55, mods: [] }, ok: win('They add your name and apologise in public. Hundreds of people click.', biz('audience', 55)), fail: out('Seen. No reply.') },
      { id: 'public', label: 'Call them out', ok: out('People enjoy the fight. A few remember your name, and a few remember the fight.', biz('audience', 30), biz('reputation', -2)) },
      { id: 'better', label: 'Publish a better version', ok: out('No mistake this time.', me('energy', -4), biz('curriculum', 5), biz('audience', 12)) },
    ],
  },
  {
    id: 'taxi_english', dept: 'market', title: 'The taxi driver wants to practise', weight: 10, cooldown: 700, body: 'Forty minutes in traffic. He knows nine hundred words and no grammar at all.', quote: 'Teacher, I am drive, you are speak!', why: 'He heard you on the phone.',
    choices: [
      { id: 'teach', label: 'Teach him one useful thing', ok: out('Ten sentences he can use tonight. He refuses to take money for the ride.', me('energy', -1), ask(10, 60, 14, 'A taxi driver who tells everybody')) },
      { id: 'cards', label: 'Leave him some of your cards', chance: { base: 0.4, mods: [] }, ok: win('He gives one to every passenger who looks like a parent.', ask(4, 25, 6, 'A card in a taxi'), ask(10, 45, 6, 'A card in a taxi')), fail: out('You find your cards on the pavement a week later.') },
      { id: 'sleep', label: 'Close your eyes', ok: out('You wake up at the wrong end of the city, rested.', me('energy', 3)) },
    ],
  },
  {
    id: 'flat_leak', dept: 'life', title: 'Water through the ceiling', weight: 11, cooldown: 700, body: 'It lands on your books. Upstairs nobody opens the door.', why: 'The pipes in your building are older than you.',
    choices: [
      { id: 'plumber', label: 'Call a plumber for the whole riser', ok: out('He fixes it for five flats. You pay, and four neighbours promise to.', cash(-700, 'Plumber'), cash(250, 'Neighbours pay their share')) },
      { id: 'save', label: 'Save the books first', ok: out('The books live. The carpet does not.', cash(-450, 'New carpet'), biz('curriculum', 1)) },
      { id: 'wait', label: 'Put a bucket under it and knock again', chance: { base: 0.5, mods: [] }, ok: out('An old man opens at last. He had fallen asleep in the bath. You check on him now and then.', me('family', 3)), fail: bad('The bucket was too small.', cash(-1300, 'Repairs after a leak')) },
    ],
  },
  {
    id: 'charity_class', dept: 'teaching', title: 'A class at the children’s home', weight: 9, once: true, body: 'Twelve children, Saturday mornings, no budget. Their teacher left in autumn.', why: 'A volunteer group is asking every teacher they can find.',
    choices: [
      { id: 'yes', label: 'Say yes for two months', ok: out('You go home exhausted and lighter.', { op: 'commit', label: 'Children’s home', hours: 3, days: 60, weeklyPay: 0 }, me('skill', 2), next('charity_after', 70, 150)) },
      { id: 'books', label: 'Send books and games', ok: out('A drawing arrives in return. You are the tall one with the big hands.', cash(-350, 'Books for children'), me('energy', 1)) },
      { id: 'no', label: 'Say you cannot right now', ok: out('“We understand,” she says, and she does.') },
    ],
  },
  {
    id: 'charity_after', dept: 'market', followUp: true, weight: 0, title: 'Somebody was watching', body: 'A woman who supports the children’s home sits on the board of a private school. She wants to meet the Saturday teacher.', why: 'You taught there for two months and told nobody.',
    choices: [
      { id: 'meet', label: 'Meet her', ok: win('She asks about the children first, and business second.', { op: 'contact', kind: 'school', stance: 24 }) },
      { id: 'children', label: 'Ask her to fund a teacher for them instead', ok: win('She does, before the tea is cold. People hear about that.', biz('reputation', 5), me('family', 3)) },
    ],
  },
  {
    id: 'old_student', dept: 'market', title: 'A student from years ago', weight: 11, once: true, body: 'You taught him the alphabet. He is six foot two and leaving for a university abroad.', quote: 'You probably do not remember me.', why: 'You have taught for years.',
    choices: [
      { id: 'story', label: 'Ask him to tell his story on video', ok: win('He does it in perfect English, and cries a little at the end.', biz('audience', 45), biz('reputation', 2)) },
      { id: 'walk', label: 'Go for a long walk with him', ok: out('You had forgotten why you do this. Now you remember.', me('energy', 7)) },
      { id: 'brother', label: 'Ask about his little brother', ok: out('Nine years old, very loud, needs English.', ask(5, 40, 24, 'Family of an old student')) },
    ],
  },
  {
    id: 'sleep', dept: 'life', title: 'Three in the morning again', weight: 12, cooldown: 420, body: 'You are lying awake doing sums. The numbers do not change.', when: [['daysIn', '>=', 20]], why: 'A lot depends on you at the moment.',
    choices: [
      { id: 'talk', label: 'Wake someone up and talk', ok: out('“Finally,” they say. They were awake too.', me('family', 5), me('energy', -2)) },
      { id: 'run', label: 'Start walking every evening', ok: out('By the second week, you sleep like a stone.', { op: 'commit', label: 'Evening walks', hours: 3, days: 45, weeklyPay: 0 }, me('health', 6), me('energy', 3)) },
      { id: 'work', label: 'Get up and work', ok: out('You get a lot done. You also put salt in your coffee.', biz('curriculum', 4), me('energy', -7)) },
    ],
  },
  {
    id: 'translator', dept: 'money', title: 'A translation by Monday', weight: 11, cooldown: 500, body: 'Sixty pages about irrigation pumps. {m:1800000}, if it is ready on Monday morning.', why: 'A friend of a friend is desperate.',
    choices: [
      { id: 'all', label: 'Do it all yourself', ok: out('You know the word for every part of a pump now, in three languages.', cash(1800, 'Translation'), me('energy', -14), me('family', -5)) },
      { id: 'split', label: 'Split it with a colleague', ok: out('Half the money, a quarter of the pain.', cash(900, 'Translation'), me('energy', -5), { op: 'contact', kind: 'tutor', stance: 8 }) },
      { id: 'no', label: 'Keep your weekend', ok: out('You read a book that has no pumps in it.', me('energy', 4), me('family', 3)) },
    ],
  },
  {
    id: 'speaking_club', dept: 'market', title: 'A café wants a speaking club', weight: 11, once: true, body: 'Wednesdays are dead. The owner in {base} offers free tables and free tea if you bring people.', when: [['canAdvertise', '>=', 1]], why: 'You are known as somebody who can fill a silence.',
    choices: [
      { id: 'weekly', label: 'Start it, every Wednesday', ok: out('Six people, then eleven, then a waiting line for chairs.', { op: 'commit', label: 'Speaking club', hours: 3, days: 60, weeklyPay: 0 }, { op: 'standing', by: 6 }, ask(10, 30, 12, 'The speaking club'), ask(25, 60, 12, 'The speaking club')) },
      { id: 'once', label: 'Try a single evening', ok: out('Loud, warm and a bit chaotic. The owner asks when the next one is.', me('energy', -3), { op: 'standing', by: 2 }, ask(4, 20, 10, 'The speaking club')) },
      { id: 'no', label: 'Say no to free tea', ok: out('The café starts a karaoke night. You can hear it from home.') },
    ],
  },
  {
    id: 'internet_fame', dept: 'market', title: 'A clip of you is everywhere', weight: 8, once: true, body: 'Somebody filmed you explaining “the” with a melon. 300,000 views, and your name is not on it.', when: [['daysIn', '>=', 45]], why: 'You once explained something well, near a phone.',
    choices: [
      { id: 'claim', label: 'Post “I am the melon teacher”', ok: win('Your phone gets hot. For one week, everyone knows a teacher.', biz('audience', 120), me('energy', -5), ask(2, 12, 4, 'The melon video')) },
      { id: 'series', label: 'Make a careful series instead', ok: out('Watermelon, pumpkin, prepositions. It grows slowly and it stays.', me('energy', -6), biz('audience', 70), biz('curriculum', 5)) },
      { id: 'hide', label: 'Hope it goes away', ok: out('It does. A woman at the bakery still gives you a look.', me('energy', 1)) },
    ],
  },
  {
    id: 'chess_neighbour', dept: 'life', title: 'The old man with the chessboard', weight: 9, once: true, body: 'He has beaten everyone in the yard and is looking at you.', why: 'You walk past him every day.',
    choices: [
      { id: 'play', label: 'Sit down and play', ok: out('You lose in eleven moves. He used to run half the schools in this city.', me('energy', 2), next('chess_favour', 40, 140)) },
      { id: 'later', label: 'Promise to play on Sunday', ok: out('Sunday comes. You forget. He does not.') },
    ],
  },
  {
    id: 'chess_favour', dept: 'market', followUp: true, weight: 0, title: 'Your chess partner makes a call', body: 'You have lost nineteen games. He has been thinking about your work and has two phone numbers for you. You may have one.', why: 'You gave him your evenings.',
    choices: [
      { id: 'school', label: 'The head of a good school', ok: win('“Tell her I sent you, and that I still play the French.”', { op: 'contact', kind: 'school', stance: 20 }) },
      { id: 'land', label: 'A man with an empty first floor', ok: win('“He is stubborn, but he is fair.”', { op: 'contact', kind: 'landlord', stance: 20 }) },
      { id: 'none', label: 'Neither. Ask for one more game', ok: out('He smiles for the first time. You win. He says he let you.', me('energy', 6), me('family', 2)) },
    ],
  },
];
