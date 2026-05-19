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
};

export type SearchResponse = {
  matches: Customer[];
  truncated?: boolean;
};

export type ErrorResponse = {
  detail: string;
};
