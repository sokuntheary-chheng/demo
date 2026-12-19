/**
 * Team profiles shown on the landing page. Edit this file only; the cards and the book modal read from it.
 *
 * Name, field of study, institute and year come from the team's own details. Everything marked TBD is a placeholder
 * and is shown as such until the team supplies it. A link left empty is hidden.
 * Portraits: apps/web/public/images/team/member-1.webp ... member-4.webp (4:5 portrait).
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
  bio: string;
  funFact: string;
  links: { linkedin: string; github: string };
}

const INSTITUTE = 'Institute of Technology of Cambodia';

export const TEAM: TeamMember[] = [
  {
    id: 'member-1',
    name: 'CHHENG Sokuntheary',
    role: 'Full-Stack Developer',
    field: 'Software Engineering',
    institute: INSTITUTE,
    year: 'Year 3',
    photo: '/images/team/member-1.webp',
    bio: 'A Software Engineering student passionate about building practical technology solutions that address real-world challenges. Focused on full-stack development, system architecture, and transforming ideas into functional, user-centered applications. Interested in leveraging technology and open data to support smarter decision-making and meaningful urban development.',
    funFact: "I'm professionally lazy, but deadlines are always my priority.",
    links: {
      linkedin: 'https://www.linkedin.com/in/sokuntheary-chheng/',
      github: 'https://github.com/sokuntheary-chheng/',
    },
  },
  {
    id: 'member-2',
    name: 'HY Leanggech',
    role: TBD,
    field: 'Telecommunication and Network Engineering',
    institute: INSTITUTE,
    year: 'Year 3',
    photo: '/images/team/member-2.webp',
    bio: TBD,
    funFact: TBD,
    links: { linkedin: '', github: '' },
  },
  {
    id: 'member-3',
    name: 'LIM Sopharoth',
    role: TBD,
    field: 'Data Science',
    institute: INSTITUTE,
    year: 'Year 3',
    photo: '/images/team/member-3.webp',
    bio: 'Data Science Engineering student at the Institute of Technology of Cambodia (ITC), passionate about data analysis, and machine learning to support sound decision-making. Skilled in database management and building the technical foundation for systems that serve underserved communities. Committed to using data and open data to solve practical problems and deliver reliable, evidence-based solutions.',
    funFact: "In a single semester I've worked on loan default risk, online retail sales, and heart disease data, so I like to say I've analyzed money, shopping, and health before I even graduated!",
    links: { linkedin: '', github: '' },
  },
  {
    id: 'member-4',
    name: 'CHIM Sreynith',
    role: TBD,
    field: 'Data Science',
    institute: INSTITUTE,
    year: 'Year 3',
    photo: '/images/team/member-4.webp',
    bio: 'Data Science student with a strong interest in applying analytical and technical skills to real-world challenges. Focused on data analysis, machine learning, and data pipeline design, with an emphasis on converting raw data into actionable insights and user-centered solutions. Committed to leveraging open data and emerging technologies to support evidence-based decision-making and sustainable urban development.',
    funFact: "I try to live my life as honestly as possible",
    links: { linkedin: '', github: 'https://github.com/sreynithchim' },
  },
];
