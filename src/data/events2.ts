import type { EventDef } from './events';

/** Stage 2 events: parents, students, contacts and daily life. All amounts and chances are GUESSES. */
const M = 1_000_000, K = 1000;
const trust = (label = 'How much they trust you') => ({ metric: 'trust' as const, per: 0.008, from: 50, label });
const memory = { metric: 'memory' as const, per: 0.012, from: 0, label: 'What they remember about you' };

export const MORE_EVENTS: EventDef[] = [
  // ---------------- parents ----------------
  {
    id: 'parent_sits_in', dept: 'students', title: '{payer} wants to sit in', weight: 16, cooldown: 120, subject: 'pupil',
    body: '{payer} asks to watch a lesson from the back of the room. “I will be very quiet,” they promise.', why: '{payer} wants to see what they are paying for.',
    choices: [
      { id: 'yes', label: 'Say yes, any day', chance: { base: 0.55, mods: [{ metric: 'energy', per: 0.006, from: 60, label: 'How rested you were' }, { metric: 'skill', per: 0.01, from: 55, label: 'Your teaching skill' }] },
        ok: { text: 'They stay for the whole lesson and leave with a page of notes. “Now I understand what she does here.”', tone: 'good', fx: [{ op: 'subject', satisfaction: 9, trust: 12, factor: 'A parent watched a good lesson' }, { op: 'remember', text: 'You let them watch a lesson', weight: 6 }] },
        fail: { text: 'It is one of those lessons. Two students arrive late, one yawns, and {payer} sees all of it.', fx: [{ op: 'subject', satisfaction: -6, trust: -4, factor: 'A parent watched a weak lesson' }] } },
      { id: 'open', label: 'Invite all parents to one open lesson', ok: { text: 'You prepare for three evenings. The room is full and people stay to talk.', tone: 'good', fx: [{ op: 'me', key: 'energy', by: -10 }, { op: 'everyone', satisfaction: 4, factor: 'The open lesson' }, { op: 'remember', text: 'You held an open lesson', weight: 5 }, { op: 'business', key: 'audience', by: 8 }] } },
      { id: 'no', label: 'Explain that it changes how students behave', chance: { base: 0.5, mods: [trust()] },
        ok: { text: '“That makes sense.” They ask for a short report instead.', fx: [{ op: 'subject', trust: 2, factor: 'Trust' }] },
        fail: { text: '“What is there to hide?” They say it as a joke. It is not a joke.', tone: 'bad', fx: [{ op: 'subject', satisfaction: -5, trust: -10, factor: 'You refused a visit' }, { op: 'remember', text: 'You did not let them watch', weight: -6 }] } },
    ],
  },
  {
    id: 'parent_daily_messages', dept: 'students', title: '{payer} writes every day', weight: 14, cooldown: 130, subject: 'pupil', priority: 'care',
    body: 'Homework, mood, the weather, a photo of a notebook. {payer} writes every evening and expects an answer.', why: '{payer} needs to feel close to what happens in lessons.',
    choices: [
      { id: 'friday', label: 'Promise one proper message every Friday', chance: { base: 0.65, mods: [trust()] },
        ok: { text: 'The daily messages stop. The Friday one gets a heart every time.', tone: 'good', fx: [{ op: 'subject', satisfaction: 6, trust: 6, factor: 'A message every Friday' }, { op: 'me', key: 'energy', by: -1 }] },
        fail: { text: 'They agree, then write on Saturday to ask about Friday.', fx: [{ op: 'me', key: 'energy', by: -4 }] } },
      { id: 'answer', label: 'Keep answering every time', ok: { text: '{payer} adores you. Your evenings belong to a chat window.', fx: [{ op: 'subject', satisfaction: 7, trust: 8, factor: 'You always answered' }, { op: 'me', key: 'energy', by: -9 }, { op: 'me', key: 'family', by: -4 }] } },
      { id: 'mute', label: 'Mute the chat and reply when you can', ok: { text: 'Peace. Then one message is missed, and it was the one that mattered.', tone: 'bad', fx: [{ op: 'subject', satisfaction: -7, trust: -9, factor: 'Unanswered messages' }, { op: 'remember', text: 'You stopped answering messages', weight: -5 }] } },
    ],
  },
  {
    id: 'parents_disagree', dept: 'students', title: 'Two parents, two answers', weight: 10, cooldown: 200, subject: 'pupil',
    body: '{payer} wants exam practice only. The other parent wrote to you this morning asking for more speaking.', why: 'The family has not agreed on what {student} needs.',
    choices: [
      { id: 'meet', label: 'Invite both for ten minutes', chance: { base: 0.6, mods: [trust()] },
        ok: { text: 'They argue in front of you, then laugh, then agree. You wrote down what they said and sent it to both.', tone: 'good', fx: [{ op: 'subject', satisfaction: 10, trust: 10, factor: 'You got both parents to agree' }, { op: 'remember', text: 'You brought the family to one plan', weight: 7 }] },
        fail: { text: 'They argue in front of you. Then they argue in the car park.', fx: [{ op: 'me', key: 'energy', by: -4 }, { op: 'subject', satisfaction: -3, factor: 'The family could not agree' }] } },
      { id: 'payer', label: 'Follow the one who pays', ok: { text: 'Simple. The other parent notices at the next family dinner.', fx: [{ op: 'subject', satisfaction: -2, trust: 3, factor: 'You took one side' }] } },
      { id: 'student', label: 'Ask {student} what they want', ok: { text: 'Nobody had asked before. {student} works harder from that day on. {payer} is not sure how to feel about it.', fx: [{ op: 'progress', by: 5 }, { op: 'subject', satisfaction: 4, trust: -3, factor: 'You asked the student' }] } },
    ],
  },
  {
    id: 'discount_rumour', dept: 'money', title: '{payer} heard about a discount', weight: 14, cooldown: 160, subject: 'any', priority: 'price', when: [['students', '>=', 3]],
    body: '{payer} has heard that someone in the group pays less.', quote: 'I am not upset. I just want to understand.', why: 'Students talk to each other about prices.',
    choices: [
      { id: 'match', label: 'Give them 10% off too', ok: { text: 'They thank you. By Friday two more people have questions.', fx: [{ op: 'subjectPrice', times: 0.9 }, { op: 'subject', satisfaction: 6, factor: 'A matched discount' }, { op: 'everyone', satisfaction: -1, factor: 'Talk about who pays what' }] } },
      { id: 'explain', label: 'Say prices are private and explain what they get', chance: { base: 0.5, mods: [trust(), memory] },
        ok: { text: '“Fair. I would not want you to tell them mine either.”', fx: [{ op: 'subject', trust: 5, factor: 'Trust' }] },
        fail: { text: '“So it is true.” They pay, but something has changed.', tone: 'bad', fx: [{ op: 'subject', satisfaction: -8, trust: -8, factor: 'They think others pay less' }, { op: 'remember', text: 'They heard others pay less', weight: -5 }] } },
      { id: 'deny', label: 'Say everyone pays the same', chance: { base: 0.55, mods: [] },
        ok: { text: 'They believe you. You hope nobody compares receipts.', fx: [] },
        fail: { text: 'They already had the other person’s message on their phone.', tone: 'bad', fx: [{ op: 'subject', satisfaction: -12, trust: -20, factor: 'You were caught in a lie' }, { op: 'business', key: 'reputation', by: -3 }, { op: 'remember', text: 'You lied to them about prices', weight: -14 }] } },
    ],
  },
  {
    id: 'gift_from_parent', dept: 'students', title: 'An expensive gift', weight: 9, cooldown: 260, subject: 'happy', priority: 'status',
    body: '{payer} hands you a bag with a watch in it. “For your work.” An exam is coming, and they mention that too.', why: '{payer} is pleased with you, and used to paying for attention.',
    choices: [
      { id: 'accept', label: 'Accept and thank them warmly', ok: { text: 'It is a nice watch. From then on, they call at any hour.', fx: [{ op: 'subject', satisfaction: 4, trust: 2, factor: 'You took the gift' }, { op: 'me', key: 'energy', by: -5 }, { op: 'later', event: 'gift_favour', min: 30, max: 80 }] } },
      { id: 'refuse', label: 'Return it kindly and accept the tea', chance: { base: 0.7, mods: [trust()] },
        ok: { text: 'They insist twice, as people do, then give in. They tell others about the teacher who said no.', tone: 'good', fx: [{ op: 'business', key: 'reputation', by: 2 }, { op: 'subject', trust: 8, factor: 'Trust' }, { op: 'remember', text: 'You returned an expensive gift', weight: 6 }] },
        fail: { text: 'They are offended. You should have found softer words.', fx: [{ op: 'subject', satisfaction: -4, trust: -5, factor: 'A gift you turned down' }] } },
      { id: 'share', label: 'Suggest books for the group instead', ok: { text: 'A box of graded readers arrives with a big ribbon and their name inside every cover.', fx: [{ op: 'business', key: 'curriculum', by: 6 }, { op: 'everyone', satisfaction: 2, factor: 'New books for the group' }] } },
    ],
  },
  {
    id: 'gift_favour', dept: 'students', followUp: true, weight: 0, title: 'About that gift',
    body: '{payer} would like you to write that {student} is “ready for B2”. {student} is not.', quote: 'It is only one sentence.', why: 'You accepted an expensive gift from them.',
    choices: [
      { id: 'write', label: 'Write it', ok: { text: 'You write it. Three weeks later another school tests {student} and calls to ask who signed the letter.', tone: 'bad', fx: [{ op: 'subject', satisfaction: 6, factor: 'You did them a favour' }, { op: 'business', key: 'reputation', by: -7 }] } },
      { id: 'honest', label: 'Write the true level and what is missing', chance: { base: 0.45, mods: [trust(), memory] },
        ok: { text: 'A long silence. “At least you are honest.” The letter is used as it is.', fx: [{ op: 'subject', trust: 7, factor: 'Trust' }, { op: 'remember', text: 'You told them the truth about the level', weight: 6 }] },
        fail: { text: '“I thought we understood each other.”', tone: 'bad', fx: [{ op: 'subject', satisfaction: -13, trust: -12, factor: 'You would not bend the truth' }] } },
    ],
  },
  {
    id: 'grandmother', dept: 'students', title: 'The real decision maker', weight: 8, cooldown: 260, subject: 'pupil',
    body: '{student}’s grandmother comes to collect them and looks you up and down. It turns out she decides everything in that house.', why: 'In many families the oldest person has the last word.',
    choices: [
      { id: 'tea', label: 'Pour her tea and ask about her work', ok: { text: 'She was a teacher for forty years. You talk until the street lights come on.', tone: 'good', fx: [{ op: 'subject', satisfaction: 8, trust: 14, factor: 'Grandmother approves' }, { op: 'remember', text: 'You showed respect to the grandmother', weight: 9 }, { op: 'me', key: 'energy', by: -2 }] } },
      { id: 'show', label: 'Show her {student}’s notebook', ok: { text: 'She reads every page and finds a spelling mistake you had missed. She seems satisfied.', fx: [{ op: 'subject', satisfaction: 5, trust: 6, factor: 'Grandmother saw the work' }] } },
      { id: 'busy', label: 'Greet her and go back to the lesson', ok: { text: 'She says nothing. She says it very clearly.', tone: 'bad', fx: [{ op: 'subject', satisfaction: -5, trust: -8, factor: 'Grandmother was not impressed' }] } },
    ],
  },
  {
    id: 'homework_war', dept: 'teaching', title: '{student} stopped doing homework', weight: 16, cooldown: 110, subject: 'pupil',
    body: 'Third week without homework. There is always a good story.', why: '{student} is a school pupil with a full timetable, and yours is the easiest thing to drop.',
    choices: [
      { id: 'tiny', label: 'Cut it to ten minutes a day', ok: { text: 'Ten minutes gets done. It is less than you wanted and more than you had.', fx: [{ op: 'progress', by: 3 }, { op: 'subject', satisfaction: 4, factor: 'Homework that fits' }] } },
      { id: 'tell', label: 'Tell {payer}', chance: { base: 0.55, mods: [trust()] },
        ok: { text: 'The notebook is full by Monday. {student} does not look at you for two lessons.', fx: [{ op: 'progress', by: 5 }, { op: 'subject', satisfaction: -2, trust: 6, factor: 'You told the parents' }] },
        fail: { text: '“You are the teacher. Is that not your job?”', tone: 'bad', fx: [{ op: 'subject', satisfaction: -5, trust: -4, factor: 'You told the parents' }] } },
      { id: 'drop', label: 'Stop setting homework for them', ok: { text: 'Everyone relaxes. In two months the others are ahead.', fx: [{ op: 'progress', by: -7 }, { op: 'subject', satisfaction: 2, factor: 'No more homework' }] } },
    ],
  },
  // ---------------- adults and students ----------------
  {
    id: 'adult_new_job', dept: 'students', title: '{student} got the job', weight: 10, cooldown: 220, subject: 'adult',
    body: '{student} passed an interview in English. The new hours clash with lessons.', quote: 'I want to continue. I just do not know when.', why: 'Your adult students use what you teach them.',
    choices: [
      { id: 'online', label: 'Offer two short online lessons a week', ok: { text: 'Lunch breaks, headphones, a sandwich. It works.', tone: 'good', fx: [{ op: 'subject', satisfaction: 9, trust: 8, factor: 'You fitted around their new job' }, { op: 'me', key: 'energy', by: -4 }, { op: 'remember', text: 'You made room for their new job', weight: 7 }] } },
      { id: 'intro', label: 'Congratulate them and ask about their colleagues', chance: { base: 0.5, mods: [trust()] },
        ok: { text: '“Our staff manager was just complaining about our emails.” You get a name and a number.', tone: 'good', fx: [{ op: 'contact', kind: 'company', stance: 8 }, { op: 'subject', satisfaction: 2, factor: 'Good wishes' }] },
        fail: { text: '“I have only been there two days,” they say. Too soon.', fx: [{ op: 'subject', trust: -3, factor: 'Trust' }] } },
      { id: 'hold', label: 'Keep the timetable as it is', ok: { text: 'They come when they can, which is about half the time.', fx: [{ op: 'progress', by: -6 }, { op: 'subject', satisfaction: -4, factor: 'Lessons clash with work' }] } },
    ],
  },
  {
    id: 'clash_in_group', dept: 'teaching', title: 'Two students do not get on', weight: 14, cooldown: 140, subject: 'any', when: [['students', '>=', 4]],
    body: '{student} corrects everyone out loud. Someone else has stopped speaking.', why: 'You have enough students for characters to clash.',
    choices: [
      { id: 'role', label: 'Give {student} a role: keep score, not correct', chance: { base: 0.6, mods: [{ metric: 'skill', per: 0.01, from: 55, label: 'Your teaching skill' }] },
        ok: { text: '{student} takes the score very seriously. The quiet one speaks on Thursday.', tone: 'good', fx: [{ op: 'everyone', satisfaction: 3, factor: 'A calmer group' }] },
        fail: { text: '{student} now corrects people and gives them points for it.', fx: [{ op: 'everyone', satisfaction: -2, factor: 'Tension in the group' }] } },
      { id: 'private', label: 'Speak to {student} alone', chance: { base: 0.5, mods: [trust()] },
        ok: { text: '“Do I do that?” They really did not know.', fx: [{ op: 'subject', trust: 5, factor: 'Trust' }, { op: 'everyone', satisfaction: 2, factor: 'A calmer group' }] },
        fail: { text: 'They are polite, and cold, and quieter than you wanted.', fx: [{ op: 'subject', satisfaction: -8, trust: -6, factor: 'A talk that hurt' }] } },
      { id: 'leave', label: 'Let them sort it out', ok: { text: 'They do not.', tone: 'bad', fx: [{ op: 'everyone', satisfaction: -4, factor: 'Tension in the group' }] } },
    ],
  },
  {
    id: 'plateau', dept: 'teaching', title: '{student} is stuck', weight: 14, cooldown: 120, subject: 'any', when: [['progress', '>=', 20], ['progress', '<=', 80]],
    body: 'Same mistakes, same score, six weeks in a row. {student} jokes about it, but the jokes are getting shorter.', why: 'Learners often stall in the middle. It is not always the teacher.',
    choices: [
      { id: 'record', label: 'Play back a recording from their first month', ok: { text: 'They listen with a hand over their face. “That was me?” They sit up straighter after that.', tone: 'good', fx: [{ op: 'subject', satisfaction: 8, factor: 'They heard how far they had come' }, { op: 'me', key: 'energy', by: -2 }] } },
      { id: 'change', label: 'Rebuild their plan over the weekend', ok: { text: 'New plan, new drills, one ruined Saturday.', fx: [{ op: 'progress', by: 8 }, { op: 'me', key: 'energy', by: -8 }, { op: 'me', key: 'family', by: -3 }] } },
      { id: 'wait', label: 'Tell them it is normal and carry on', chance: { base: 0.45, mods: [trust()] },
        ok: { text: 'It was normal. In three weeks something clicks.', fx: [{ op: 'progress', by: 4 }] },
        fail: { text: 'They wanted more from you than “it is normal”.', fx: [{ op: 'subject', satisfaction: -7, factor: 'They felt stuck' }] } },
    ],
  },
  {
    id: 'cheating', dept: 'teaching', title: 'A perfect essay', weight: 10, cooldown: 200, subject: 'any',
    body: '{student} hands in two flawless pages with words they have never used. It took them, they say, twenty minutes.', why: 'Writing tools are free and homework is boring.',
    choices: [
      { id: 'ask', label: 'Ask them to explain three of the words', ok: { text: 'They manage one. You both laugh, a little painfully, and write it again together.', fx: [{ op: 'progress', by: 4 }, { op: 'subject', satisfaction: 1, trust: 4, factor: 'You handled it lightly' }] } },
      { id: 'call', label: 'Call it out in front of everyone', ok: { text: 'Nobody does it again. {student} does not speak for a week.', tone: 'bad', fx: [{ op: 'subject', satisfaction: -12, trust: -12, factor: 'You embarrassed them' }, { op: 'remember', text: 'You embarrassed them in front of others', weight: -9 }] } },
      { id: 'praise', label: 'Say nothing and give it a good mark', ok: { text: 'Next week there are four flawless essays.', fx: [{ op: 'progress', by: -4 }, { op: 'everyone', satisfaction: -2, factor: 'Homework stopped meaning anything' }] } },
      { id: 'use', label: 'Teach the group how to use such tools well', ok: { text: 'You prepare it properly. They argue with the machine for an hour, in English.', tone: 'good', fx: [{ op: 'me', key: 'energy', by: -6 }, { op: 'everyone', satisfaction: 3, factor: 'A lesson about writing tools' }] } },
    ],
  },
  {
    id: 'exam_nerves', dept: 'students', title: '{student} calls at eleven at night', weight: 12, cooldown: 150, subject: 'any', when: [['progress', '>=', 65]],
    body: 'The exam is tomorrow and {student} cannot breathe properly.', quote: 'I have forgotten everything.', why: 'Exams scare people, and you are the one they trust.',
    choices: [
      { id: 'talk', label: 'Talk them down for half an hour', ok: { text: 'You talk about breakfast, the bus and the first question. They sleep. You do not, much.', tone: 'good', fx: [{ op: 'me', key: 'energy', by: -5 }, { op: 'subject', satisfaction: 8, trust: 12, factor: 'You were there the night before' }, { op: 'remember', text: 'You picked up the night before an exam', weight: 10 }] } },
      { id: 'message', label: 'Send a short list for the morning', ok: { text: 'Four lines. They read it on the bus.', fx: [{ op: 'subject', satisfaction: 3, trust: 3, factor: 'A list for the morning' }] } },
      { id: 'sleep', label: 'See it in the morning', ok: { text: 'By then they are already in the exam room.', fx: [{ op: 'subject', satisfaction: -4, trust: -6, factor: 'You were not there' }] } },
    ],
  },
  {
    id: 'teaching_idea', dept: 'teaching', title: 'A good idea on the bus', weight: 9, cooldown: 120, when: [['energy', '>=', 60]],
    body: 'A whole unit falls into place in your head between two stops: a mystery, told only through emails.', why: 'You are rested enough to have ideas.',
    choices: [
      { id: 'build', label: 'Give it the weekend', ok: { text: 'It is the best thing you have made. You will use it for years.', tone: 'good', fx: [{ op: 'business', key: 'curriculum', by: 9 }, { op: 'me', key: 'energy', by: -7 }, { op: 'me', key: 'family', by: -3 }] } },
      { id: 'note', label: 'Write it down for later', ok: { text: 'You keep a third of it.', fx: [{ op: 'business', key: 'curriculum', by: 2 }] } },
      { id: 'share', label: 'Post the idea in your channel', ok: { text: 'Other teachers pass it around. One of them sells it a month later.', fx: [{ op: 'business', key: 'audience', by: 18 }, { op: 'business', key: 'curriculum', by: 3 }] } },
    ],
  },
  // ---------------- contacts and market ----------------
  {
    id: 'company_enquiry', dept: 'market', title: 'A company asks about staff training', weight: 10, cooldown: 300, when: [['reputation', '>=', 52]],
    body: 'A trading company wants its sales people to stop using translation apps in front of clients. They are “just looking”.', why: 'Your name has reached someone who buys training.',
    choices: [
      { id: 'visit', label: 'Go and see them', ok: { text: 'Security desk, glass lift, bad coffee. The staff manager takes your number and means it.', fx: [{ op: 'me', key: 'energy', by: -3 }, { op: 'contact', kind: 'company', stance: 9 }] } },
      { id: 'price', label: 'Send a price list', ok: { text: '“Received, thank you.” It joins the other price lists.', fx: [{ op: 'contact', kind: 'company', stance: -2 }] } },
      { id: 'no', label: 'Say you only teach groups of your own', ok: { text: 'They thank you and call the next number.', fx: [] } },
    ],
  },
  {
    id: 'school_knocks', dept: 'market', title: 'A deputy head you keep meeting', weight: 9, cooldown: 300, when: [['daysIn', '>=', 30]],
    body: 'Third time this month, same bakery, same queue. She runs the timetable at a school two streets away.', why: 'Tashkent is a big city made of small neighbourhoods.',
    choices: [
      { id: 'chat', label: 'Introduce yourself and ask about her day', ok: { text: 'By the time the bread comes you know about the leaking roof and the missing English teacher.', tone: 'good', fx: [{ op: 'contact', kind: 'school', stance: 7 }] } },
      { id: 'card', label: 'Hand her your card', ok: { text: 'She looks at it politely and puts it with the receipts.', fx: [{ op: 'contact', kind: 'school', stance: -3 }] } },
      { id: 'nod', label: 'Nod and take your bread', ok: { text: 'It is good bread.', fx: [] } },
    ],
  },
  {
    id: 'tutor_poach', dept: 'market', title: 'Another tutor writes to your students', weight: 11, cooldown: 240, when: [['students', '>=', 4]],
    body: 'Someone found your student list in a public group chat and offered everyone a free month.', why: 'Your student chat was easy to find.',
    choices: [
      { id: 'call', label: 'Call the tutor directly', chance: { base: 0.5, mods: [{ metric: 'reputation', per: 0.01, from: 50, label: 'Your reputation' }] },
        ok: { text: 'They are young, embarrassed and quite nice. You end up talking for an hour.', tone: 'good', fx: [{ op: 'contact', kind: 'tutor', stance: 5 }] },
        fail: { text: '“It is a free market.” They hang up first.', fx: [{ op: 'everyone', satisfaction: -3, factor: 'A free month somewhere else' }] } },
      { id: 'students', label: 'Tell your students openly what happened', ok: { text: 'Most had ignored it. They like that you said something.', fx: [{ op: 'everyone', satisfaction: 1, factor: 'You were open with them' }] } },
      { id: 'match', label: 'Offer everyone a free lesson', ok: { text: 'They take it. Nobody had been planning to leave.', fx: [{ op: 'me', key: 'energy', by: -7 }, { op: 'everyone', satisfaction: 3, factor: 'A free extra lesson' }] } },
    ],
  },
  {
    id: 'interview_request', dept: 'market', title: 'A blogger wants an interview', weight: 8, cooldown: 280, when: [['canAdvertise', '>=', 1], ['reputation', '>=', 54]],
    body: 'Forty thousand followers and a bright green sofa. The topic: “Why most tutors waste your money”.', why: 'People have started to mention your name.',
    choices: [
      { id: 'honest', label: 'Go, and be honest', chance: { base: 0.6, mods: [{ metric: 'energy', per: 0.006, from: 60, label: 'How rested you were' }] },
        ok: { text: 'You say what others will not. The clip travels.', tone: 'good', fx: [{ op: 'business', key: 'audience', by: 70 }, { op: 'business', key: 'reputation', by: 3 }, { op: 'enquiry', min: 2, max: 10, trust: 10, source: 'The interview' }] },
        fail: { text: 'They cut your best sentence in half. The half that is left sounds arrogant.', tone: 'bad', fx: [{ op: 'business', key: 'audience', by: 40 }, { op: 'business', key: 'reputation', by: -5 }] } },
      { id: 'safe', label: 'Go, and stay careful', ok: { text: 'You are polite about everyone. It gets a few hundred views.', fx: [{ op: 'business', key: 'audience', by: 14 }] } },
      { id: 'no', label: 'Decline', ok: { text: 'They interview someone else, who takes your lines.', fx: [] } },
    ],
  },
  {
    id: 'student_channel', dept: 'market', title: '{student} made a video about you', weight: 10, cooldown: 220, subject: 'happy',
    body: '{student} filmed a lesson without asking and posted it. It is funny, flattering and shows everyone’s faces.', why: '{student} likes your lessons enough to show them off.',
    choices: [
      { id: 'blur', label: 'Ask them to hide the faces and repost', ok: { text: 'It takes ten minutes. It loses half its views and none of your parents.', tone: 'good', fx: [{ op: 'business', key: 'audience', by: 16 }, { op: 'subject', trust: 3, factor: 'Trust' }] } },
      { id: 'leave', label: 'Leave it up', chance: { base: 0.5, mods: [] },
        ok: { text: 'It does very well. Nobody complains.', fx: [{ op: 'business', key: 'audience', by: 45 }] },
        fail: { text: 'A father calls. His daughter is in the second row and nobody asked him.', tone: 'bad', fx: [{ op: 'business', key: 'reputation', by: -6 }, { op: 'business', key: 'audience', by: 20 }, { op: 'everyone', satisfaction: -3, factor: 'A video without permission' }] } },
      { id: 'delete', label: 'Ask them to delete it', ok: { text: 'They do. They look a bit deflated.', fx: [{ op: 'subject', satisfaction: -5, factor: 'You asked them to delete a video' }] } },
    ],
  },
  // ---------------- job and life ----------------
  {
    id: 'manager_lunch', dept: 'job', title: 'Lunch with your manager', weight: 12, cooldown: 170, when: [['employed', '>=', 1]],
    body: 'Just the two of you, by accident. Your manager is tired and talking more than usual.', why: 'You still share a canteen.',
    choices: [
      { id: 'listen', label: 'Mostly listen', ok: { text: 'Two teachers are leaving and the owner wants more hours for the same money. You are the first to be told.', tone: 'good', fx: [{ op: 'goodwill', by: 7 }] } },
      { id: 'plans', label: 'Mention you would like to teach a little on your own', chance: { base: 0.5, mods: [{ metric: 'goodwill', per: 0.012, from: 50, label: 'How your manager sees you' }] },
        ok: { text: '“Do it properly and ask me properly,” they say. It is not a no.', tone: 'good', fx: [{ op: 'contact', kind: 'employer', stance: 14 }, { op: 'goodwill', by: 2 }] },
        fail: { text: 'The mood changes at once. “Read your contract.”', fx: [{ op: 'goodwill', by: -6 }] } },
      { id: 'raise', label: 'Ask about a raise', chance: { base: 0.3, mods: [{ metric: 'goodwill', per: 0.012, from: 50, label: 'How your manager sees you' }] },
        ok: { text: 'You get 6%, starting this month.', tone: 'good', fx: [{ op: 'salary', times: 1.06 }] },
        fail: { text: '“Not this year.” They finish their soup quickly.', fx: [{ op: 'goodwill', by: -4 }] } },
    ],
  },
  {
    id: 'colleague_joins', dept: 'job', title: 'A colleague wants in', weight: 8, cooldown: 330, when: [['employed', '>=', 1], ['daysIn', '>=', 20]],
    body: 'A colleague you like has guessed your plan. “If you leave, take me with you.”', why: 'You two have been talking after work.',
    choices: [
      { id: 'careful', label: 'Say you cannot promise anything yet', ok: { text: '“But you did not say no.” They keep it to themselves.', fx: [{ op: 'contact', kind: 'tutor', stance: 2 }] } },
      { id: 'yes', label: 'Say yes, you will build it together', chance: { base: 0.5, mods: [] },
        ok: { text: 'You draw plans on napkins until closing time.', fx: [{ op: 'contact', kind: 'tutor', stance: 14 }, { op: 'me', key: 'energy', by: 4 }] },
        fail: { text: 'They tell one person. By Monday your manager knows.', tone: 'bad', fx: [{ op: 'goodwill', by: -13 }, { op: 'contact', kind: 'tutor', stance: 6 }] } },
      { id: 'no', label: 'Say there is no plan', ok: { text: 'They nod. They do not believe you, and they do not ask again.', fx: [] } },
    ],
  },
  {
    id: 'neighbour_noise', dept: 'life', title: 'The flat above is being rebuilt', weight: 8, cooldown: 330,
    body: 'Drilling from eight until six, for “two weeks, maybe three”. You cannot think, let alone plan.', why: 'This one is chance. Half the city is under construction.',
    choices: [
      { id: 'library', label: 'Work from a library', ok: { text: 'Quiet, free, and closed on the day you need it most.', fx: [{ op: 'me', key: 'energy', by: -3 }] } },
      { id: 'desk', label: 'Rent a desk for the month', ok: { text: 'Fast internet and people who do not drill. You get to know the manager.', fx: [{ op: 'cash', amount: -900 * K, note: 'Desk for a month' }, { op: 'business', key: 'curriculum', by: 4 }, { op: 'contact', kind: 'landlord', stance: 8 }] } },
      { id: 'talk', label: 'Go up with a melon and agree on quiet hours', chance: { base: 0.6, mods: [] },
        ok: { text: 'The foreman eats two slices and stops the drill from one to four.', tone: 'good', fx: [{ op: 'cash', amount: -40 * K, note: 'A very good melon' }] },
        fail: { text: 'He eats two slices and changes nothing.', fx: [{ op: 'cash', amount: -40 * K, note: 'A very good melon' }, { op: 'me', key: 'energy', by: -8 }] } },
    ],
  },
  {
    id: 'old_teacher', dept: 'life', title: 'Your old teacher is in hospital', weight: 6, once: true,
    body: 'The person who made you love this language is on the fourth floor, asking who still remembers irregular verbs.', why: 'This one is chance. People you owe do not stay young.',
    choices: [
      { id: 'visit', label: 'Go every week', ok: { text: 'You go to give something back and leave with notebooks: forty years of lessons, in pencil.', tone: 'good', fx: [{ op: 'me', key: 'energy', by: -5 }, { op: 'me', key: 'family', by: 4 }, { op: 'business', key: 'curriculum', by: 14 }, { op: 'me', key: 'skill', by: 2 }] } },
      { id: 'once', label: 'Visit once with flowers', ok: { text: 'They correct your grammar twice. It is a good hour.', fx: [{ op: 'cash', amount: -150 * K, note: 'Flowers' }, { op: 'me', key: 'skill', by: 1 }] } },
      { id: 'message', label: 'Send a warm message', ok: { text: 'They answer with a voice note. You listen to it more than once.', fx: [{ op: 'me', key: 'energy', by: -1 }] } },
    ],
  },
  {
    id: 'phone_stolen', dept: 'life', title: 'Your phone is gone', weight: 6, cooldown: 600,
    body: 'It was in your pocket on the metro. Every student, every chat, every payment note was on it.', why: 'This one is chance.',
    choices: [
      { id: 'new', label: 'Buy a new one today', ok: { text: 'Most of it comes back from the cloud. You set a longer password.', fx: [{ op: 'cash', amount: -2.8 * M, note: 'New phone' }] } },
      { id: 'cheap', label: 'Buy a cheap one and rebuild by hand', ok: { text: 'You call everyone, one by one. Two conversations turn out to be useful.', fx: [{ op: 'cash', amount: -900 * K, note: 'Cheap phone' }, { op: 'me', key: 'energy', by: -7 }, { op: 'everyone', satisfaction: 1, factor: 'You called them yourself' }] } },
      { id: 'wait', label: 'Borrow a spare from family for now', ok: { text: 'The battery lasts two hours. People think you are ignoring them.', tone: 'bad', fx: [{ op: 'everyone', satisfaction: -4, factor: 'You were hard to reach' }, { op: 'me', key: 'family', by: -2 }] } },
    ],
  },
  {
    id: 'football', dept: 'life', title: 'Friends need one more player', weight: 9, cooldown: 90, when: [['spare', '>=', 22]],
    body: 'Thursday night, a small pitch, eight people who are not as fast as they remember.', why: 'You have some room in your week.',
    choices: [
      { id: 'play', label: 'Play', ok: { text: 'You lose 9–4 and your knees complain for two days. You feel ten years younger.', tone: 'good', fx: [{ op: 'me', key: 'energy', by: 6 }, { op: 'me', key: 'health', by: 4 }, { op: 'me', key: 'family', by: 2 }] } },
      { id: 'every', label: 'Join them every week', ok: { text: 'Thursday becomes sacred. So does the plov after it.', fx: [{ op: 'commit', label: 'Thursday football', hours: 3, days: 90, weeklyPay: 0 }, { op: 'me', key: 'health', by: 9 }, { op: 'me', key: 'energy', by: 5 }] } },
      { id: 'no', label: 'Say you have work', ok: { text: 'You do have work. You do about half of it.', fx: [{ op: 'me', key: 'health', by: -1 }] } },
    ],
  },
];
