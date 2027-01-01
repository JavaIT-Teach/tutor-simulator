import type { Role } from '../engine/types';

/**
 * Small daily problems that somebody on the team solves without asking.
 * who: the first of these people who is at work takes it; "teacher" is the teacher of that student.
 * does: what a good person does. slip: what a weaker one may do instead.
 * Not here on purpose: big decisions, new chances, contracts, your family and your health. Those stay with the player.
 */
export interface Duty { who: Role[]; does: string; slip: string }
export const DUTIES: Record<string, Duty> = {
  // the branch
  power_cut: { who: ['manager'], does: 'cafe', slip: 'move' },
  dark_block: { who: ['manager'], does: 'cafe', slip: 'candle' },
  heating: { who: ['manager'], does: 'heaters', slip: 'online' },
  lead_water: { who: ['manager'], does: 'fix', slip: 'tape' },
  price_jump: { who: ['manager'], does: 'pay', slip: 'screen' },
  mahalla_elder: { who: ['manager'], does: 'tea', slip: 'papers' },
  // the team
  team_sick: { who: ['hr', 'manager'], does: 'rest', slip: 'short' },
  team_birthday: { who: ['hr', 'manager'], does: 'day', slip: 'say' },
  team_idea: { who: ['hr'], does: 'try', slip: 'no' },
  team_steal: { who: ['hr'], does: 'share', slip: 'ask' },
  team_rival: { who: ['hr'], does: 'grow', slip: 'free' },
  lead_pay: { who: ['hr'], does: 'rule', slip: 'hush' },
  // lessons
  homework_war: { who: ['teacher', 'support', 'head'], does: 'tiny', slip: 'tell' },
  plateau: { who: ['teacher', 'support', 'head'], does: 'record', slip: 'wait' },
  clash_in_group: { who: ['teacher', 'head'], does: 'role', slip: 'leave' },
  cheating: { who: ['teacher', 'head'], does: 'ask', slip: 'praise' },
  exam_nerves: { who: ['teacher', 'support', 'head'], does: 'message', slip: 'sleep' },
  progress_complaint: { who: ['teacher', 'head'], does: 'evidence', slip: 'homework' },
  team_parent: { who: ['head', 'hr'], does: 'invite', slip: 'trust' },
  // parents and messages
  parent_daily_messages: { who: ['assistant'], does: 'friday', slip: 'mute' },
  parent_sits_in: { who: ['assistant'], does: 'yes', slip: 'no' },
  parents_disagree: { who: ['assistant'], does: 'student', slip: 'payer' },
  discount_rumour: { who: ['assistant'], does: 'explain', slip: 'deny' },
  brings_friend: { who: ['assistant'], does: 'thanks', slip: 'later' },
  grandmother: { who: ['assistant'], does: 'show', slip: 'busy' },
  // adverts and videos
  ad_blocked: { who: ['marketing'], does: 'papers', slip: 'agency' },
  review_bad: { who: ['marketing'], does: 'reply', slip: 'quiet' },
  student_channel: { who: ['marketing'], does: 'blur', slip: 'delete' },
  lead_delete: { who: ['marketing'], does: 'now', slip: 'blur' },
  copied_notes: { who: ['marketing'], does: 'write', slip: 'public' },
  // papers
  portal_down: { who: ['finance'], does: 'queue', slip: 'pay' },
};
