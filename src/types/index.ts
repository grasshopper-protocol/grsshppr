export type Notification = {
  id: string;
  type: string;
  message: string;
  resourceId: string | null;
  priority: string;
  read: boolean;
  createdAt: string;
};

export type Mentor = {
  mentorId: string;
  name: string;
  image: string | null;
  slug: string | null;
};

export type Session = {
  id: string;
  startsAt: Date;
  endsAt: Date;
  status: string;
  videoUrl?: string | null; // the mentor's own link (ADR-0026) or the Google Meet link calendar sync created (RFC-0012)
};
