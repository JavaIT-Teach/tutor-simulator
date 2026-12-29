import type { EventDef } from './events';
const K = 1000;

/** Stage 3: marketing, districts, space and seasons. Every amount and chance is a GUESS. {base} is the district you teach in. */
export const MARKET_EVENTS: EventDef[] = [
  {
    id: 'review_bad', dept: 'market', title: 'One star, in public', weight: 14, cooldown: 260, body: 'A parent in a {base} group chat calls your lessons “a waste of money”. Forty people have seen it.', quote: 'My son learned nothing.',
    when: [['students', '>=', 4]], why: 'More students means more opinions.',
    choices: [
      { id: 'reply', label: 'Answer calmly, with facts', chance: { base: 0.55, mods: [{ metric: 'reputation', per: 0.008, from: 50, label: 'Your reputation' }] }, ok: { text: 'Two other parents answer for you before you finish typing the second message.', tone: 'good', fx: [{ op: 'standing', by: 4 }] }, fail: { text: 'Now it is a conversation, and it is still going at midnight.', tone: 'bad', fx: [{ op: 'standing', by: -6 }, { op: 'me', key: 'energy', by: -4 }] } },
      { id: 'call', label: 'Call the parent privately', hint: 'Takes time and energy', ok: { text: 'They wanted to be heard. The post disappears. They may even come back.', fx: [{ op: 'me', key: 'energy', by: -4 }, { op: 'standing', by: -1 }, { op: 'enquiry', min: 40, max: 130, trust: 6, source: 'The parent who once complained' }] } },
      { id: 'quiet', label: 'Leave it alone', ok: { text: 'It slides down the chat. Some people keep a screenshot.', fx: [{ op: 'standing', by: -4 }] } },
    ],
  },
  {
    id: 'blogger', dept: 'market', title: 'A blogger offers a post', weight: 10, cooldown: 300, body: '18,000 followers, mostly mothers. One story and one post for {m:900000}.', when: [['canAdvertise', '>=', 1], ['daysIn', '>=', 60]], why: 'Someone showed the blogger your channel.',
    choices: [
      { id: 'pay', label: 'Pay for the post', chance: { base: 0.5, mods: [{ metric: 'reputation', per: 0.006, from: 50, label: 'What people find when they look you up' }] }, ok: { text: 'Your phone does not stop for two days.', tone: 'good', fx: [{ op: 'cash', amount: -900 * K, note: 'Blogger post' }, { op: 'business', key: 'audience', by: 60 }, { op: 'enquiry', min: 1, max: 5, trust: 6, source: 'A blogger’s post' }, { op: 'enquiry', min: 2, max: 12, trust: 6, source: 'A blogger’s post' }, { op: 'enquiry', min: 5, max: 20, trust: 4, source: 'A blogger’s post' }] }, fail: { text: 'Lots of hearts. The followers turn out to live in three other cities.', fx: [{ op: 'cash', amount: -900 * K, note: 'Blogger post' }, { op: 'business', key: 'audience', by: 25 }] } },
      { id: 'swap', label: 'Offer lessons for their child instead', chance: { base: 0.4, mods: [] }, ok: { text: 'Deal. The child is a delight and talks about you on camera.', tone: 'good', fx: [{ op: 'commit', label: 'Blogger’s child', hours: 2, days: 60, weeklyPay: 0 }, { op: 'business', key: 'audience', by: 50 }, { op: 'enquiry', min: 10, max: 40, trust: 12, source: 'A blogger’s family' }] }, fail: { text: '“I prefer cash.” Fair.', fx: [] } },
      { id: 'no', label: 'Say no', ok: { text: 'They post about a yoghurt instead.', fx: [] } },
    ],
  },
  {
    id: 'ad_blocked', dept: 'market', title: 'Your advert is frozen', weight: 26, cooldown: 240, body: 'The platform wants proof that you may teach. The advert waits, and the days run.', when: [['campaigns', '>=', 1]], why: 'You are running adverts, and someone reported one.',
    choices: [
      { id: 'papers', label: 'Send your registration papers', ok: { text: 'It is back the next morning, with a small badge.', fx: [{ op: 'me', key: 'energy', by: -2 }, { op: 'standing', by: 2 }] } },
      { id: 'agency', label: 'Pay an agency to sort it out', ok: { text: 'One call from them and it is live in an hour. They send you a price list for next time.', fx: [{ op: 'cash', amount: -250 * K, note: 'Advert agency' }] } },
      { id: 'new', label: 'Make a new account', ok: { text: 'Quick. Your followers do not come with you.', fx: [{ op: 'business', key: 'audience', by: -20 }] } },
    ],
  },
  {
    id: 'school_fair', dept: 'market', title: 'A table at the school fair', weight: 34, cooldown: 300, body: 'A school in {base} has one free table on Saturday, between the honey and the chess club.', when: [['month', '>=', 8], ['month', '<=', 10], ['canAdvertise', '>=', 1]], why: 'It is the busy season, and schools hold fairs.',
    choices: [
      { id: 'table', label: 'Take the table', ok: { text: 'You test forty children in three hours. Your voice is gone.', fx: [{ op: 'cash', amount: -200 * K, note: 'School fair table' }, { op: 'me', key: 'energy', by: -8 }, { op: 'standing', by: 5 }, { op: 'enquiry', min: 1, max: 6, trust: 10, source: 'The school fair' }, { op: 'enquiry', min: 3, max: 14, trust: 10, source: 'The school fair' }, { op: 'contact', kind: 'school', stance: 6 }] } },
      { id: 'walk', label: 'Just walk around and talk', ok: { text: 'You buy honey and meet the head teacher.', fx: [{ op: 'me', key: 'energy', by: -2 }, { op: 'contact', kind: 'school', stance: 5 }] } },
      { id: 'rest', label: 'Keep your Saturday', ok: { text: 'You sleep until ten. It is wonderful.', fx: [{ op: 'me', key: 'energy', by: 4 }, { op: 'me', key: 'family', by: 2 }] } },
    ],
  },
  {
    id: 'mahalla_elder', dept: 'market', title: 'The mahalla elder wants a word', weight: 12, cooldown: 320, body: 'Children come and go at your door all day. The elder in {base} would like to know who you are.', when: [['roomGroups', '>=', 1]], why: 'You teach in the district, and neighbours notice.',
    choices: [
      { id: 'tea', label: 'Bring sweets and sit down for tea', ok: { text: 'Two hours, four stories, one new friend who knows everybody.', fx: [{ op: 'cash', amount: -80 * K, note: 'Sweets for the elder' }, { op: 'standing', by: 5 }, { op: 'enquiry', min: 10, max: 60, trust: 16, source: 'The mahalla elder' }] } },
      { id: 'free', label: 'Offer a free seat to a family in need', ok: { text: 'The elder nods for a long time. The whole street knows by evening.', tone: 'good', fx: [{ op: 'commit', label: 'A free seat', hours: 1, days: 90, weeklyPay: 0 }, { op: 'standing', by: 8 }] } },
      { id: 'papers', label: 'Show your papers and get back to work', ok: { text: 'All correct. The elder leaves, and so does the warmth.', fx: [{ op: 'standing', by: -3 }] } },
    ],
  },
  {
    id: 'rent_up', dept: 'space', title: 'The owner wants more rent', weight: 24, cooldown: 330, body: 'Everything is getting more expensive, the owner says. 20% more from next month.', when: [['ownRoom', '>=', 1]], why: 'You rent a room of your own, and prices in the city are rising.',
    choices: [
      { id: 'argue', label: 'Bargain', chance: { base: 0.5, mods: [{ metric: 'standing', per: 0.006, from: 50, label: 'Your name in the district' }] }, ok: { text: 'You meet at 8%. You both complain. That is how you know it is fair.', fx: [{ op: 'rentTimes', times: 1.08 }] }, fail: { text: 'There is already someone else on the phone, the owner says. Perhaps there is.', fx: [{ op: 'rentTimes', times: 1.2 }] } },
      { id: 'lessons', label: 'Offer free lessons for the owner’s daughter', ok: { text: 'She is twelve and wants to be a pilot. The rent stays where it is.', fx: [{ op: 'commit', label: 'The owner’s daughter', hours: 2, days: 90, weeklyPay: 0 }] } },
      { id: 'pay', label: 'Agree', ok: { text: 'You sign. The owner fixes the door handle that same day.', fx: [{ op: 'rentTimes', times: 1.2 }, { op: 'contact', kind: 'landlord', stance: 5 }] } },
    ],
  },
  {
    id: 'heating', dept: 'space', title: 'Seven degrees indoors', weight: 30, cooldown: 300, body: 'The heating stopped in the night. Your first group arrives in an hour, in coats.', when: [['roomGroups', '>=', 1], ['month', '<=', 2]], why: 'It is winter, and the pipes in {base} are old.',
    choices: [
      { id: 'heaters', label: 'Buy two heaters', ok: { text: 'By the second lesson, people are taking off their hats.', fx: [{ op: 'cash', amount: -600 * K, note: 'Heaters' }, { op: 'everyone', satisfaction: 2, factor: 'You kept them warm' }] } },
      { id: 'online', label: 'Teach from home this week', ok: { text: 'Everyone joins from under a blanket. Half the cameras are off.', fx: [{ op: 'everyone', satisfaction: -1.5, factor: 'A week of cold-weather online lessons' }] } },
      { id: 'game', label: 'Teach standing up, with games', chance: { base: 0.6, mods: [{ metric: 'energy', per: 0.006, from: 60, label: 'Your energy' }] }, ok: { text: 'They will tell this story for years.', tone: 'good', fx: [{ op: 'me', key: 'energy', by: -6 }, { op: 'everyone', satisfaction: 3, factor: 'The freezing lesson that was fun' }] }, fail: { text: 'Three people catch a cold. One of them is you.', tone: 'bad', fx: [{ op: 'me', key: 'health', by: -8 }, { op: 'everyone', satisfaction: -3, factor: 'A freezing room' }] } },
    ],
  },
  {
    id: 'empty_hours', dept: 'space', title: 'Someone wants your empty hours', weight: 26, cooldown: 280, body: 'A drawing teacher asks to use your room when you are not there.', when: [['ownRoom', '>=', 1]], why: 'Your room is empty most of the day.',
    choices: [
      { id: 'rent', label: 'Rent it to her', ok: { text: 'Money every week, and paint on one chair.', fx: [{ op: 'commit', label: 'Drawing teacher rents your room', hours: 1, days: 120, weeklyPay: 350 * K }] } },
      { id: 'share', label: 'Let her in free, and share students', chance: { base: 0.6, mods: [] }, ok: { text: 'Her parents ask who teaches English. She points at your door.', tone: 'good', fx: [{ op: 'enquiry', min: 5, max: 25, trust: 14, source: 'The drawing teacher' }, { op: 'enquiry', min: 20, max: 60, trust: 14, source: 'The drawing teacher' }] }, fail: { text: 'She is lovely. Her students are all five years old.', fx: [{ op: 'me', key: 'family', by: 1 }] } },
      { id: 'no', label: 'Keep it for yourself', ok: { text: 'You like the quiet. You put a plant by the window.', fx: [{ op: 'me', key: 'energy', by: 2 }] } },
    ],
  },
  {
    id: 'summer_camp', dept: 'market', title: 'A summer camp needs English', weight: 40, cooldown: 300, body: 'Six weeks in the hills, mornings only. {m:900000} a week.', when: [['month', '>=', 6], ['month', '<=', 7], ['canTeach', '>=', 1]], why: 'Summer is quiet for lessons and busy for camps.',
    choices: [
      { id: 'go', label: 'Take it', ok: { text: 'Fresh air, bad coffee, sixty children shouting irregular verbs.', fx: [{ op: 'commit', label: 'Summer camp', hours: 14, days: 42, weeklyPay: 900 * K }, { op: 'enquiry', min: 60, max: 90, trust: 14, source: 'A summer camp family' }] } },
      { id: 'week', label: 'Do one week as a guest', ok: { text: 'Enough to meet the parents. Not enough to need a holiday after it.', fx: [{ op: 'commit', label: 'Summer camp guest week', hours: 14, days: 7, weeklyPay: 900 * K }, { op: 'enquiry', min: 50, max: 90, trust: 10, source: 'A summer camp family' }] } },
      { id: 'no', label: 'Stay in the city', ok: { text: 'The city is hot and empty. You plan September in peace.', fx: [{ op: 'business', key: 'curriculum', by: 3 }] } },
    ],
  },
  {
    id: 'navruz_table', dept: 'market', title: 'Navruz on your street', weight: 60, cooldown: 330, body: 'The street in {base} is cooking sumalak all night. Everybody will be there.', when: [['month', '>=', 3], ['month', '<=', 3]], why: 'It is March.',
    choices: [
      { id: 'stir', label: 'Stay and stir until morning', ok: { text: 'By dawn you know everyone’s name, and everyone knows yours.', tone: 'good', fx: [{ op: 'me', key: 'energy', by: -8 }, { op: 'me', key: 'family', by: 3 }, { op: 'standing', by: 5 }] } },
      { id: 'visit', label: 'Bring your family for an hour', ok: { text: 'Warm bowls, old songs, one long conversation about your prices.', fx: [{ op: 'me', key: 'family', by: 5 }, { op: 'standing', by: 2 }] } },
      { id: 'work', label: 'Use the quiet night to work', ok: { text: 'You finish two units. You can hear the music from your desk.', fx: [{ op: 'business', key: 'curriculum', by: 4 }, { op: 'me', key: 'family', by: -3 }] } },
    ],
  },
  {
    id: 'thanks_abuse', dept: 'market', title: 'Somebody is counting friends', weight: 22, cooldown: 400, once: true, body: 'One father has “brought” three people this month. Two of them are his cousins, who never came to a lesson.', when: [['thanks', '>=', 1], ['students', '>=', 4]], why: 'You pay people who bring friends.',
    choices: [
      { id: 'rule', label: 'Pay only after the first month', ok: { text: 'A clear rule. Most people think it was always like that.', fx: [{ op: 'business', key: 'reputation', by: 1 }] } },
      { id: 'pay', label: 'Pay him and smile', ok: { text: 'He tells everyone how generous you are. Everyone.', fx: [{ op: 'cash', amount: -300 * K, note: 'Thank-you money' }, { op: 'enquiry', min: 5, max: 30, trust: 8, source: 'The father with many cousins' }] } },
      { id: 'refuse', label: 'Refuse, and say why', ok: { text: 'He laughs, a bit too loudly. The cousins stop greeting you.', fx: [{ op: 'standing', by: -3 }] } },
    ],
  },
];
