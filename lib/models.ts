export type SlotBooking = {
  day: string; // "21 May" | "22 May"
  timeslot: string; // e.g. "8:45 AM"
  notes: string | null;
  deposited: boolean; // payment slip uploaded
};

export type Customer = {
  preferred_name: string;
  email: string;
  personal_email: string;
  whatsapp: string;
  program: string;
  preferred_date: string;
  minimal_frames: number;
  luxury_frames: number;
  extra_prints: number;
  notes: string;
  registered_at: string; // ISO 8601 with +07:00 offset
  is_early_bird: boolean;
  bookings: SlotBooking[]; // 21 / 22 May time-slot bookings, if any
};

export type SearchResponse = {
  matches: Customer[];
  truncated?: boolean;
};

export type SlotRow = {
  time: string;
  status: "FREE" | "BOOKED";
  booked_by: string;
  email: string;
  paid: string; // "YES" | "PRE-PAID" | ""
};

export type DaySchedule = {
  day: string; // "21 May"
  slots: SlotRow[];
  booked: number;
  free: number;
};

export type ScheduleResponse = {
  schedules: DaySchedule[];
};

export type ErrorResponse = {
  detail: string;
};

export type QueueItem = {
  id: string;
  name: string;
  email: string;
  luxury_frames: number;
  minimal_frames: number;
  all_prints: number;
  free_prints: number;
  external_print: number;
  additional_time: number;
  deposit: number; // 0 or 1
  note: string;
  added_at: string; // ISO 8601
};

export type QueueResponse = {
  items: QueueItem[];
};
