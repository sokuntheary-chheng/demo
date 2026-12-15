/**
 * Team profiles shown on the landing page. Edit this file only; the cards and the book modal read from it.
 *
 * Name, field of study, institute and year come from the team's own details. Everything marked TBD is a placeholder
 * and is shown as such until the team supplies it. A link left empty is hidden.
 * Portraits: apps/web/public/images/team/member-1.png ... member-4.png (4:5, see the report for sizes).
 */
export const TBD = '[TO BE PROVIDED]';

export interface TeamMember {
  id: string;
  name: string;
  role: string;
  field: string;
  institute: string;
  year: string;
  photo: string;
  quote: string;
  bio: string;
  contributions: string[];
  skills: string[];
  links: { linkedin: string; github: string };
}

const INSTITUTE = 'Institute of Technology of Cambodia';

export const TEAM: TeamMember[] = [
  {
    id: 'member-1',
    name: 'CHHENG Sokuntheary',
    role: TBD,
    field: 'Software Engineering',
    institute: INSTITUTE,
    year: 'Year 3',
    photo: '/images/team/member-1.png',
    quote: '',
    bio: TBD,
    contributions: [TBD],
    skills: [TBD],
    links: { linkedin: '', github: '' },
  },
  {
    id: 'member-2',
    name: 'HY Leanggech',
    role: TBD,
    field: 'Telecommunication and Network Engineering',
    institute: INSTITUTE,
    year: 'Year 3',
    photo: '/images/team/member-2.png',
    quote: '',
    bio: TBD,
    contributions: [TBD],
    skills: [TBD],
    links: { linkedin: '', github: '' },
  },
  {
    id: 'member-3',
    name: 'LIM Sopharoth',
    role: TBD,
    field: 'Data Science',
    institute: INSTITUTE,
    year: 'Year 3',
    photo: '/images/team/member-3.png',
    quote: '',
    bio: TBD,
    contributions: [TBD],
    skills: [TBD],
    links: { linkedin: '', github: '' },
  },
  {
    id: 'member-4',
    name: 'CHIM Sreynith',
    role: TBD,
    field: 'Data Science',
    institute: INSTITUTE,
    year: 'Year 3',
    photo: '/images/team/member-4.png',
    quote: '',
    bio: TBD,
    contributions: [TBD],
    skills: [TBD],
    links: { linkedin: '', github: '' },
  },
];
