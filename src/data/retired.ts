/**
 * Events that no longer turn up. They had nothing to do with what the player did, so they felt random.
 * They stay in the files, because old saves may still have one open.
 */
export const RETIRED = new Set(['book_rep', 'taxi_english', 'chess_neighbour', 'found_wallet', 'foreigner_lost', 'football', 'school_knocks', 'internet_fame', 'old_student', 'navruz_table', 'scam_call', 'grandmother', 'fake_inspector', 'team_hire_friend', 'thanks_abuse']);
/** Small matters of a tutor who works alone. A bigger school does not hear about them. The number is the last stage where they come. */
export const SMALL: Record<string, number> = { old_teacher: 2, neighbour_noise: 2, phone_stolen: 2, tooth: 2, flat_leak: 2, sleep: 2, heat: 2, teaching_idea: 2, classmate_idea: 2, charity_class: 2, guest_lecture: 2, lend_kit: 2, dark_block: 2, price_jump: 2, side_gig: 2, translator: 2, examiner: 2, laptop: 2, workshop: 2, room_deal: 2, speaking_club: 2, blogger: 3, interview_request: 3, free_lessons_friend: 2, adult_new_job: 3, gift_from_parent: 3, exam_nerves: 3, homework_war: 3, plateau: 3, clash_in_group: 3, cheating: 3, parents_disagree: 3, parent_daily_messages: 3, parent_sits_in: 3, power_cut: 3, school_fair: 3, summer_camp: 3, navruz: 4, team_birthday: 3, flu: 3 };
