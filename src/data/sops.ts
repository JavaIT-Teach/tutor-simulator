/**
 * Everything an SOP can be built from. The engine runs these blocks one by one.
 *
 * `fx` holds what a block does to the person it is used on: [points, when?]. All matching lines add up.
 * `when` is a list of words that must all be true ("!" means not). See `is()` in engine/sop.ts.
 * Every number here is a GUESS. The game never tells the player which blocks are good.
 */
export type TaskId = 'enquiry' | 'trial' | 'lesson' | 'late' | 'absent' | 'progress' | 'leaving';
export type Role = 'assistant' | 'teacher';
export interface Task { id: TaskId; name: string; role: Role; icon: string; start: string; ran: string; basic: Basic[] }
/** The ready steps every task begins with: a block, days to wait, or an If with both sides. */
export type Basic = string | number | { if: string; yes: Basic[]; no: Basic[] }
export interface Act { id: string; tasks: TaskId[]; kind: 'say' | 'do' | 'hand'; text: string; min: number; fx?: [number, string?][]; set?: string[]; need?: string[]; op?: string }
export interface Cond { id: string; tasks: TaskId[]; text: string; need?: string; test: string }

export const TASKS: Task[] = [
  { id: 'enquiry', name: 'Answer a new enquiry', role: 'assistant', icon: 'people', start: 'Someone writes and asks about lessons', ran: 'The steps ended and nobody told them what happens next', basic: ['e_hi', 'e_goal', 'e_level', 'e_time', { if: 'fits', yes: ['e_price', 'h_trial'], no: ['h_wait'] }] },
  { id: 'trial', name: 'Give a trial lesson', role: 'teacher', icon: 'goal', start: 'A trial lesson begins', ran: 'The trial ended and nobody asked them to join', basic: ['t_hello', 't_test', { if: 'exam', yes: ['t_real'], no: ['t_game'] }, 't_price', 'h_sell'] },
  { id: 'lesson', name: 'Teach a lesson', role: 'teacher', icon: 'board', start: 'A lesson begins', ran: '', basic: ['c_review', 'c_explain', { if: 'mixed', yes: ['c_two'], no: ['c_pairs'] }, 'c_book', 'c_homework'] },
  { id: 'late', name: 'Chase a late payment', role: 'assistant', icon: 'coin', start: 'A payment is a week late', ran: 'The steps ended and the money has not arrived', basic: ['l_soft', 5, 'l_check', { if: 'paid', yes: ['l_thanks'], no: ['h_boss'] }] },
  { id: 'absent', name: 'Follow up missed lessons', role: 'assistant', icon: 'door', start: 'A student misses two lessons in a row', ran: '', basic: ['a_ask', { if: 'often', yes: ['h_boss'], no: ['a_home'] }] },
  { id: 'progress', name: 'Report progress', role: 'assistant', icon: 'level', start: 'The 26th of each month, for each student', ran: '', basic: ['p_marks', { if: 'half', yes: ['p_good'], no: ['p_weak'] }, 'p_next'] },
  { id: 'leaving', name: 'Talk to someone who wants to stop', role: 'assistant', icon: 'moon', start: 'A student says they may stop', ran: 'The steps ended and nobody asked them to stay', basic: ['v_why', { if: 'wsummer', yes: ['v_hold'], no: ['v_sorry'] }, 'h_keep'] },
];

const E: TaskId[] = ['enquiry'], T: TaskId[] = ['trial'], C: TaskId[] = ['lesson'], L: TaskId[] = ['late'], A: TaskId[] = ['absent'], P: TaskId[] = ['progress'], V: TaskId[] = ['leaving'];

export const ACTS: Act[] = [
  // ---------------- a new enquiry ----------------
  { id: 'e_hi', tasks: E, kind: 'say', text: '“Hello, and thank you for writing.”', min: 1, fx: [[2]] },
  { id: 'e_goal', tasks: E, kind: 'say', text: '“What do you need English for?”', min: 2, set: ['goal'], fx: [[6], [4, 'results']] },
  { id: 'e_payer', tasks: E, kind: 'say', text: '“Is this for you or for your child?”', min: 1, set: ['payer'], fx: [[2]] },
  { id: 'e_level', tasks: E, kind: 'say', text: '“What is your level now?”', min: 1, set: ['level'], fx: [[-4], [3, 'adult']] },
  { id: 'e_three', tasks: E, kind: 'do', text: 'Find their level with three short questions', min: 6, set: ['level'], fx: [[3], [3, 'results'], [-3, 'quick']] },
  { id: 'e_test', tasks: E, kind: 'do', text: 'Send the 40-minute online level test', min: 3, set: ['level'], fx: [[-6], [-9, 'quick'], [-4, 'adult'], [3, 'results']] },
  { id: 'e_time', tasks: E, kind: 'say', text: '“Which time of day suits you?”', min: 1, set: ['time'], fx: [[3]] },
  { id: 'e_where', tasks: E, kind: 'say', text: '“Which part of the city are you in?”', min: 1, set: ['district'], fx: [[1], [-2, 'guarded']] },
  { id: 'e_budget', tasks: E, kind: 'say', text: '“What is your budget?”', min: 1, set: ['budget'], fx: [[-5], [-6, 'status'], [-5, 'guarded'], [4, 'price']] },
  { id: 'e_price', tasks: E, kind: 'say', text: '“It costs {price} a month.”', min: 1, set: ['price'], fx: [[-9, '!k:goal'], [1, 'k:goal'], [5, 'price k:goal'], [-9, 'poor']] },
  { id: 'e_hide', tasks: E, kind: 'say', text: '“We talk about the price when you visit.”', min: 1, fx: [[-3], [-10, 'price'], [-5, 'quick']] },
  { id: 'e_list', tasks: E, kind: 'do', text: 'Send the full price list and rules', min: 2, set: ['price'], fx: [[-5], [-5, 'quick'], [4, 'price']] },
  { id: 'e_method', tasks: E, kind: 'say', text: '“Let me explain our method.”', min: 6, fx: [[-3], [-6, 'quick'], [6, 'results k:goal'], [3, 'status']] },
  { id: 'e_best', tasks: E, kind: 'say', text: '“We are the best tutors in {base}.”', min: 1, fx: [[-2], [7, 'status'], [-6, 'guarded']] },
  { id: 'e_promise', tasks: E, kind: 'say', text: '“We promise you will reach your goal in three months.”', min: 1, fx: [[10], [4, 'results']], op: 'promise' },
  { id: 'e_story', tasks: E, kind: 'say', text: '“A student of ours had the same goal. May I tell you?”', min: 4, need: ['goal'], fx: [[5], [5, 'results'], [-5, 'quick']] },
  { id: 'e_voice', tasks: E, kind: 'do', text: 'Send a voice message', min: 2, fx: [[0], [6, 'care'], [-6, 'quick']] },
  { id: 'e_call', tasks: E, kind: 'do', text: 'Phone them', min: 9, fx: [[4], [5, 'care'], [-10, 'guarded']] },
  { id: 'e_photos', tasks: E, kind: 'do', text: 'Send photos of the room and the groups', min: 2, fx: [[2], [4, 'care'], [2, 'status']] },
  { id: 'e_seat', tasks: E, kind: 'say', text: '“There is one place left.”', min: 1, fx: [[2], [6, 'quick'], [-9, 'guarded']] },
  { id: 'e_today', tasks: E, kind: 'say', text: '“Pay today and get 10% off.”', min: 1, fx: [[2], [9, 'price'], [-7, 'guarded'], [-6, 'status']], op: 'tenOff' },
  { id: 'e_friend', tasks: E, kind: 'say', text: '“Do you know anyone else who needs lessons?”', min: 1, fx: [[-7]] },
  { id: 'e_docs', tasks: E, kind: 'do', text: 'Ask them to fill in a registration form', min: 2, set: ['level', 'time', 'payer', 'goal', 'district'], fx: [[-9], [-6, 'quick'], [-4, 'guarded']] },
  { id: 'e_again', tasks: E, kind: 'say', text: '“Hello again. Are you still looking for lessons?”', min: 1, fx: [[7, 'late'], [-8, '!late']] },
  { id: 'h_trial', tasks: E, kind: 'hand', text: 'Book a free trial lesson', min: 2, op: 'trial' },
  { id: 'h_wait', tasks: E, kind: 'hand', text: 'Put them on the waiting list', min: 1, op: 'waitlist' },
  { id: 'h_place', tasks: E, kind: 'hand', text: 'Give them a place without a trial', min: 3, need: ['level', 'time'], op: 'place' },
  { id: 'h_send', tasks: E, kind: 'hand', text: 'Recommend another tutor', min: 2, op: 'recommend' },
  { id: 'h_no', tasks: E, kind: 'hand', text: 'Say you cannot help', min: 1, op: 'refuse' },

  // ---------------- a trial lesson ----------------
  { id: 't_hello', tasks: T, kind: 'do', text: 'Shake hands and learn one thing about them', min: 3, fx: [[4], [4, 'care']] },
  { id: 't_askgoal', tasks: T, kind: 'say', text: '“What would you like to be able to do in English?”', min: 3, set: ['goal'], fx: [[3], [3, 'results']] },
  { id: 't_test', tasks: T, kind: 'do', text: 'Give a written grammar test', min: 30, set: ['level'], fx: [[-7], [-5, 'pupil'], [6, 'results']] },
  { id: 't_speak', tasks: T, kind: 'do', text: 'Get them speaking in the first five minutes', min: 10, set: ['level'], fx: [[7], [-5, 'guarded']] },
  { id: 't_every', tasks: T, kind: 'do', text: 'Correct every mistake', min: 10, fx: [[-9], [8, 'results'], [-5, 'pupil']] },
  { id: 't_two', tasks: T, kind: 'do', text: 'Fix two mistakes, then try again', min: 10, fx: [[8]] },
  { id: 't_slides', tasks: T, kind: 'do', text: 'Present the course with slides', min: 15, fx: [[-7], [8, 'status'], [-4, 'quick']] },
  { id: 't_game', tasks: T, kind: 'do', text: 'Play a word game', min: 10, fx: [[1], [6, 'pupil'], [-6, 'adult results']] },
  { id: 't_real', tasks: T, kind: 'do', text: 'Do one task from their real goal', min: 15, need: ['goal'], fx: [[10]] },
  { id: 't_parent', tasks: T, kind: 'do', text: 'Invite the parent to sit in', min: 1, need: ['pupil'], fx: [[1], [6, 'care'], [-5, 'results']] },
  { id: 't_free', tasks: T, kind: 'do', text: 'Give another twenty minutes for free', min: 20, fx: [[2], [4, 'price'], [-7, 'quick']] },
  { id: 't_others', tasks: T, kind: 'say', text: '“Other tutors teach the old way.”', min: 2, fx: [[-6], [4, 'status']] },
  { id: 't_talent', tasks: T, kind: 'say', text: '“You have real talent.”', min: 1, fx: [[2], [7, 'status'], [-6, 'guarded']] },
  { id: 't_weak', tasks: T, kind: 'say', text: '“There is a lot of work to do here.”', min: 2, fx: [[-7], [8, 'results']] },
  { id: 't_show', tasks: T, kind: 'say', text: '“Here is what you can do now that you could not an hour ago.”', min: 3, fx: [[6], [-8, '!practised']] },
  { id: 't_plan', tasks: T, kind: 'do', text: 'Send a written plan the same evening', min: 15, set: ['plan'], fx: [[4], [6, 'results'], [-3, 'quick']] },
  { id: 't_price', tasks: T, kind: 'say', text: '“It is {price} a month, and the first month is not binding.”', min: 1, set: ['price'], fx: [[4], [3, 'guarded'], [-6, 'poor']] },
  { id: 't_discount', tasks: T, kind: 'say', text: '“For you, the first month is half price.”', min: 1, fx: [[5], [9, 'price'], [-5, 'status']], op: 'half' },
  { id: 't_think', tasks: T, kind: 'say', text: '“Take your time and think about it.”', min: 1, fx: [[1], [8, 'guarded'], [-6, 'quick']] },
  { id: 'h_sell', tasks: T, kind: 'hand', text: 'Ask them to join', min: 3, op: 'sell' },
  { id: 'h_sellplace', tasks: T, kind: 'hand', text: 'Ask them to join, and give them a group at once', min: 5, need: ['level', 'time'], op: 'sellplace' },

  // ---------------- teaching a lesson ----------------
  { id: 'c_wait', tasks: C, kind: 'do', text: 'Wait until everyone has arrived', min: 10, fx: [[-5]] },
  { id: 'c_warm', tasks: C, kind: 'do', text: 'Start with a quick game', min: 10, fx: [[3], [3, 'pupil'], [-3, 'adult results']] },
  { id: 'c_review', tasks: C, kind: 'do', text: 'Go over the last lesson', min: 10, fx: [[4], [3, 'lvl1']] },
  { id: 'c_check', tasks: C, kind: 'do', text: 'Check homework one by one', min: 20, fx: [[-3], [5, 'results'], [-5, 'big']] },
  { id: 'c_pairscheck', tasks: C, kind: 'do', text: 'Let them check homework in pairs', min: 8, fx: [[3]] },
  { id: 'c_explain', tasks: C, kind: 'do', text: 'Explain the grammar at the board', min: 25, fx: [[-4], [6, 'exam'], [-4, 'talker']] },
  { id: 'c_brief', tasks: C, kind: 'do', text: 'Explain one point with three examples', min: 10, fx: [[5]] },
  { id: 'c_pairs', tasks: C, kind: 'do', text: 'Speaking in pairs', min: 20, fx: [[6], [4, 'talker'], [-4, 'lvl1 mixed']] },
  { id: 'c_turns', tasks: C, kind: 'do', text: 'Ask each student in turn', min: 20, fx: [[4], [-9, 'big'], [-3, 'quick']] },
  { id: 'c_aloud', tasks: C, kind: 'do', text: 'Read the text aloud, one after another', min: 15, fx: [[-6], [3, 'lvl1']] },
  { id: 'c_listen', tasks: C, kind: 'do', text: 'Listen twice, then answer questions', min: 15, fx: [[3], [3, 'exam']] },
  { id: 'c_film', tasks: C, kind: 'do', text: 'Watch part of a film', min: 25, fx: [[-2], [5, 'pupil'], [-7, 'exam'], [3, 'lvl3']] },
  { id: 'c_mock', tasks: C, kind: 'do', text: 'Do an exam task against the clock', min: 25, fx: [[-4], [12, 'exam'], [-4, 'lvl1']] },
  { id: 'c_book', tasks: C, kind: 'do', text: 'Work through the book in silence', min: 25, fx: [[-7], [3, 'exam'], [2, 'guarded']] },
  { id: 'c_two', tasks: C, kind: 'do', text: 'Give two versions of the task, easy and hard', min: 20, fx: [[2], [10, 'mixed']] },
  { id: 'c_life', tasks: C, kind: 'do', text: 'Do a task from real life', min: 20, fx: [[6], [4, 'talker']] },
  { id: 'c_write', tasks: C, kind: 'do', text: 'Write a short text', min: 20, fx: [[1], [6, 'exam'], [-3, 'lvl1']] },
  { id: 'c_words', tasks: C, kind: 'do', text: 'Copy thirty new words', min: 15, fx: [[-5], [2, 'results']] },
  { id: 'c_own', tasks: C, kind: 'do', text: 'Explain in the students’ own language', min: 10, fx: [[-2], [8, 'lvl1'], [-6, 'lvl3']] },
  { id: 'c_only', tasks: C, kind: 'do', text: 'Allow English only', min: 0, fx: [[1], [-9, 'lvl1'], [5, 'lvl3']] },
  { id: 'c_phones', tasks: C, kind: 'do', text: 'Practise with an app on their phones', min: 15, fx: [[-3], [3, 'pupil'], [-4, 'results']] },
  { id: 'c_fix', tasks: C, kind: 'do', text: 'Tell each student one thing to fix', min: 10, fx: [[6], [3, 'results'], [2, 'care']] },
  { id: 'c_praise', tasks: C, kind: 'say', text: '“Everything was perfect today!”', min: 1, fx: [[1], [2, 'status'], [-3, 'results']] },
  { id: 'c_homework', tasks: C, kind: 'do', text: 'Set ten minutes of homework', min: 5, fx: [[4], [3, 'results']] },
  { id: 'c_lots', tasks: C, kind: 'do', text: 'Set two hours of homework', min: 5, fx: [[-5], [5, 'exam'], [3, 'results']] },
  { id: 'c_chat', tasks: C, kind: 'do', text: 'End with a five-minute chat', min: 5, fx: [[2], [3, 'care']] },

  // ---------------- a late payment ----------------
  { id: 'l_check', tasks: L, kind: 'do', text: 'Check if the money has arrived', min: 1, set: ['paid'] },
  { id: 'l_soft', tasks: L, kind: 'say', text: '“A small reminder about this month’s lessons.”', min: 1, fx: [[-1], [-12, 'paid']], op: 'remind' },
  { id: 'l_firm', tasks: L, kind: 'say', text: '“Your payment is late. Please pay today.”', min: 1, fx: [[-8], [-6, 'status'], [-12, 'paid']], op: 'push' },
  { id: 'l_call', tasks: L, kind: 'do', text: 'Phone them about it', min: 6, fx: [[-3], [4, 'care'], [-6, 'guarded'], [-10, 'paid']], op: 'push' },
  { id: 'l_group', tasks: L, kind: 'do', text: 'Post the names of late payers in the group chat', min: 2, fx: [[-22], [-8, 'status']], op: 'push' },
  { id: 'l_child', tasks: L, kind: 'say', text: '“Please tell your parents about the payment.”', min: 1, need: ['pupil'], fx: [[-11]], op: 'remind' },
  { id: 'l_ask', tasks: L, kind: 'say', text: '“Is everything all right at home?”', min: 3, fx: [[5], [5, 'care'], [-4, 'guarded']] },
  { id: 'l_half', tasks: L, kind: 'do', text: 'Offer to take half now and half in two weeks', min: 3, fx: [[7]], op: 'split' },
  { id: 'l_week', tasks: L, kind: 'say', text: '“Another week is fine.”', min: 1, fx: [[7]], op: 'delay' },
  { id: 'l_fine', tasks: L, kind: 'do', text: 'Add a 5% late fee', min: 2, fx: [[-12], [-6, 'price']], op: 'fine' },
  { id: 'l_receipt', tasks: L, kind: 'do', text: 'Send the bill with your card number', min: 2, fx: [[-2], [3, 'quick'], [-10, 'paid']], op: 'remind' },
  { id: 'l_door', tasks: L, kind: 'do', text: 'Do not let the student into the lesson', min: 2, fx: [[-24]], op: 'push' },
  { id: 'l_pause', tasks: L, kind: 'do', text: 'Pause lessons until they pay', min: 3, fx: [[-11]], op: 'pause' },
  { id: 'l_thanks', tasks: L, kind: 'say', text: '“It arrived. Thank you!”', min: 1, fx: [[5, 'paid'], [-7, '!paid']] },

  // ---------------- missed lessons ----------------
  { id: 'a_ask', tasks: A, kind: 'say', text: '“We missed you. Is everything all right?”', min: 2, set: ['why'], fx: [[7], [4, 'care']] },
  { id: 'a_parent', tasks: A, kind: 'do', text: 'Tell the parent', min: 2, need: ['pupil'], fx: [[4], [3, 'results']] },
  { id: 'a_home', tasks: A, kind: 'do', text: 'Send what they missed', min: 3, fx: [[5], [3, 'results']], op: 'catch1' },
  { id: 'a_extra', tasks: A, kind: 'do', text: 'Offer a short catch-up call', min: 25, fx: [[7]], op: 'catch3' },
  { id: 'a_rule', tasks: A, kind: 'say', text: '“Please remember that missed lessons are not refunded.”', min: 1, fx: [[-9], [-3, 'price']] },
  { id: 'a_warn', tasks: A, kind: 'say', text: '“One more time and you may lose your place.”', min: 1, fx: [[-14]] },
  { id: 'a_refund', tasks: A, kind: 'do', text: 'Give money back for the missed lessons', min: 3, fx: [[4], [7, 'price']], op: 'refund' },
  { id: 'a_photo', tasks: A, kind: 'do', text: 'Send a photo of the group having fun', min: 1, fx: [[-2], [4, 'pupil'], [-3, 'guarded']] },
  { id: 'a_online', tasks: A, kind: 'say', text: '“You can join by video next time.”', min: 1, fx: [[0], [7, 'online']] },
  { id: 'a_doctor', tasks: A, kind: 'say', text: '“Please send a note from the doctor.”', min: 1, fx: [[-11]] },
  { id: 'a_test', tasks: A, kind: 'do', text: 'Give them a test on what they missed', min: 10, fx: [[-7], [5, 'results']], op: 'catch1' },

  // ---------------- a progress report ----------------
  { id: 'p_marks', tasks: P, kind: 'do', text: 'Send marks and attendance', min: 3, fx: [[1], [5, 'results'], [-3, 'care']] },
  { id: 'p_good', tasks: P, kind: 'say', text: '“Here is one thing that went well.”', min: 2, fx: [[5], [3, 'care']] },
  { id: 'p_weak', tasks: P, kind: 'say', text: '“Here are the weak points.”', min: 2, fx: [[-3], [8, 'results'], [-6, 'status']] },
  { id: 'p_rank', tasks: P, kind: 'do', text: 'Show their place in the group', min: 1, fx: [[-5], [10, 'status ahead'], [-9, '!ahead']] },
  { id: 'p_chat', tasks: P, kind: 'do', text: 'Post everyone’s results in the group chat', min: 1, fx: [[-9], [8, 'status ahead'], [-6, '!ahead']] },
  { id: 'p_video', tasks: P, kind: 'do', text: 'Send a 30-second video of them speaking', min: 6, fx: [[7], [4, 'status'], [-9, 'guarded']] },
  { id: 'p_long', tasks: P, kind: 'do', text: 'Write a two-page report', min: 20, fx: [[1], [6, 'results'], [-6, 'quick']] },
  { id: 'p_short', tasks: P, kind: 'do', text: 'Write three lines', min: 3, fx: [[4], [-2, 'results']] },
  { id: 'p_next', tasks: P, kind: 'say', text: '“Next month we will work on this.”', min: 2, fx: [[5], [2, 'results']] },
  { id: 'p_home', tasks: P, kind: 'say', text: '“Please practise with them for an hour a day.”', min: 1, need: ['pupil'], fx: [[-7], [4, 'results']] },
  { id: 'p_ask', tasks: P, kind: 'say', text: '“Is there anything you would like to change?”', min: 2, fx: [[2], [9, 'unhappy'], [3, 'care']] },
  { id: 'p_sell', tasks: P, kind: 'say', text: '“Would you like a second course as well?”', min: 1, fx: [[-7], [-4, 'price']] },
  { id: 'p_refer', tasks: P, kind: 'say', text: '“Do you know someone else who would like lessons?”', min: 1, fx: [[-2], [-9, 'unhappy']], op: 'refer' },
  { id: 'p_fine', tasks: P, kind: 'say', text: '“Everything is going very well!”', min: 1, fx: [[4], [-14, 'unhappy']] },

  // ---------------- someone wants to stop ----------------
  { id: 'v_why', tasks: V, kind: 'say', text: '“What made you decide?”', min: 4, set: ['why'], fx: [[6], [4, 'care'], [-3, 'guarded']] },
  { id: 'v_sorry', tasks: V, kind: 'say', text: '“We are sorry it did not work out.”', min: 1, fx: [[1], [5, 'unhappy']] },
  { id: 'v_lower', tasks: V, kind: 'do', text: 'Offer 15% off from now on', min: 2, fx: [[3], [11, 'price'], [-5, 'status'], [8, 'w:price']], op: 'lower' },
  { id: 'v_hold', tasks: V, kind: 'do', text: 'Offer a month off and keep their place', min: 2, fx: [[2], [16, 'w:summer'], [6, 'w:own']], op: 'hold' },
  { id: 'v_after', tasks: V, kind: 'say', text: '“After everything we did for you?”', min: 1, fx: [[-17]] },
  { id: 'v_show', tasks: V, kind: 'do', text: 'Show how far they have come', min: 5, fx: [[4], [8, 'results'], [-7, 'unhappy']] },
  { id: 'v_worse', tasks: V, kind: 'say', text: '“You will not find better teachers.”', min: 1, fx: [[-9], [4, 'status']] },
  { id: 'v_notice', tasks: V, kind: 'say', text: '“You must tell us one month in advance.”', min: 2, fx: [[-14]] },
  { id: 'v_fixed', tasks: V, kind: 'say', text: '“Tell us what to change and we will do it this week.”', min: 3, need: ['why'], fx: [[4], [12, 'w:unhappy']] },
  { id: 'v_free', tasks: V, kind: 'do', text: 'Offer two free lessons', min: 2, fx: [[5], [6, 'price']], op: 'free2' },
  { id: 'v_call', tasks: V, kind: 'do', text: 'Phone them', min: 10, fx: [[3], [7, 'care'], [-7, 'guarded']] },
  { id: 'v_exam', tasks: V, kind: 'say', text: '“The exam is close. This is a bad time to stop.”', min: 2, need: ['goal'], fx: [[-4], [11, 'exam']] },
  { id: 'v_door', tasks: V, kind: 'say', text: '“You can always come back.”', min: 1, set: ['door'], fx: [[4]] },
  { id: 'h_keep', tasks: V, kind: 'hand', text: 'Ask them to stay', min: 2, op: 'keep' },
  { id: 'h_bye', tasks: V, kind: 'hand', text: 'Say goodbye', min: 2, op: 'goodbye' },

  // ---------------- every office task ----------------
  { id: 'h_boss', tasks: ['enquiry', 'trial', 'late', 'absent', 'leaving'], kind: 'hand', text: 'Pass it to you', min: 1, op: 'boss' },
  { id: 'h_end', tasks: ['enquiry', 'trial', 'lesson', 'late', 'absent', 'progress', 'leaving'], kind: 'hand', text: 'Stop here', min: 0, op: 'end' },
];

const office: TaskId[] = ['enquiry', 'trial', 'late', 'absent', 'progress', 'leaving'];
export const CONDS: Cond[] = [
  { id: 'askprice', tasks: E, text: 'they asked about the price', test: 'poor' },
  { id: 'adult', tasks: office, text: 'the student is an adult', need: 'payer', test: 'adult' },
  { id: 'lvl1', tasks: [...E, ...T], text: 'their level is A2', need: 'level', test: 'lvl1' },
  { id: 'lvl2', tasks: [...E, ...T], text: 'their level is B1', need: 'level', test: 'lvl2' },
  { id: 'lvl3', tasks: [...E, ...T], text: 'their level is B2', need: 'level', test: 'lvl3' },
  { id: 'exam', tasks: office, text: 'they are preparing for an exam', need: 'goal', test: 'exam' },
  { id: 'morning', tasks: [...E, ...T], text: 'they want mornings', need: 'time', test: 'p:morning' },
  { id: 'afternoon', tasks: [...E, ...T], text: 'they want afternoons', need: 'time', test: 'p:afternoon' },
  { id: 'evening', tasks: [...E, ...T], text: 'they want evenings', need: 'time', test: 'p:evening' },
  { id: 'fits', tasks: [...E, ...T], text: 'a group with their level and time has a free place', need: 'level', test: 'fits' },
  { id: 'far', tasks: [...E, ...T], text: 'they live far from your lessons', need: 'district', test: 'far' },
  { id: 'poor', tasks: [...E, ...T], text: 'their budget is below your price', need: 'budget', test: 'short' },
  { id: 'late', tasks: [...E, ...L, ...V], text: 'two days or more have passed', test: 'late' },
  { id: 'paid', tasks: L, text: 'the money has arrived', need: 'paid', test: 'paid' },
  { id: 'first', tasks: L, text: 'they have never paid late before', test: 'firstlate' },
  { id: 'big', tasks: L, text: 'they owe for more than one month', test: 'owes2' },
  { id: 'often', tasks: A, text: 'they miss more than one lesson in four', test: 'often' },
  { id: 'half', tasks: [...P, ...V], text: 'they are more than halfway to their goal', test: 'half' },
  { id: 'new', tasks: [...L, ...A, ...P, ...V], text: 'they joined less than two months ago', test: 'new' },
  { id: 'wprice', tasks: V, text: 'the reason is money', need: 'why', test: 'w:price' },
  { id: 'wsummer', tasks: V, text: 'the reason is summer', need: 'why', test: 'w:summer' },
  { id: 'wunhappy', tasks: V, text: 'the reason is the lessons', need: 'why', test: 'w:unhappy' },
  { id: 'wown', tasks: V, text: 'the reason is their own life', need: 'why', test: 'w:own' },
  { id: 'mixed', tasks: C, text: 'the levels in the group are mixed', test: 'g:mixed' },
  { id: 'bigg', tasks: C, text: 'more than five students are in the group', test: 'g:big' },
  { id: 'low', tasks: C, text: 'most of the group is A2', test: 'g:low' },
  { id: 'exams', tasks: C, text: 'most of the group is preparing for an exam', test: 'g:exam' },
  { id: 'grown', tasks: C, text: 'most of the group are adults', test: 'g:adult' },
  { id: 'video', tasks: C, text: 'the lesson is online', test: 'g:online' },
];
export const WAITS = [1, 2, 3, 5, 7, 14];

/**
 * What the weekly review made of a step the player wrote. It lives in world.json, never on this page.
 * `like` borrows everything from a ready-made block. Otherwise the fields mean the same as in Act and Cond.
 * `often` is for an If the game cannot check: how often the answer is yes.
 */
export interface OwnStep { task: TaskId; kind: 'say' | 'do' | 'hand' | 'if'; text: string; like?: string; min?: number; fx?: [number, string?][]; set?: string[]; need?: string[]; op?: string; test?: string; often?: number; reason: string }
const PERSON = ['price', 'results', 'care', 'status', 'quick', 'guarded', 'adult', 'pupil', 'poor', 'lvl1', 'lvl2', 'lvl3', 'exam', 'talker', 'online', 'unhappy', 'half', 'new', 'often'];
/** The words a step or an If of this task may test. */
export const wordsFor = (t: TaskId, kind: 'if' | 'step') => new Set([
  ...(t === 'lesson' && kind === 'if' ? [] : PERSON),
  ...(kind === 'if' ? [] : ACTS.filter((a) => a.tasks.includes(t)).flatMap((a) => a.fx ?? []).flatMap(([, q]) => q?.split(' ') ?? [])),
  ...CONDS.filter((c) => c.tasks.includes(t) && (kind === 'if' || t !== 'lesson')).flatMap((c) => c.test.split(' ')),
].map((x) => x.replace('!', '')));
export const opsFor = (t: TaskId) => new Set(ACTS.filter((a) => a.tasks.includes(t)).flatMap((a) => a.op ?? []));
