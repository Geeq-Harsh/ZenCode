import { db } from './src/firebase';
import { collection, doc, setDoc } from 'firebase/firestore';

const skillsPool = ['React', 'Node.js', 'TypeScript', 'Python', 'C++', 'Java', 'Go', 'Rust', 'AWS', 'Docker', 'Kubernetes', 'GraphQL', 'Tailwind CSS', 'Next.js', 'Firebase', 'PostgreSQL', 'MongoDB', 'Redis'];
const interestsPool = ['AI', 'Machine Learning', 'Web3', 'Blockchain', 'Game Development', 'Cybersecurity', 'Cloud Computing', 'IoT', 'Data Science', 'DevOps', 'Mobile Apps', 'AR/VR'];
const languagesPool = ['JavaScript', 'Python', 'C++', 'Java', 'Go', 'Rust', 'Ruby', 'PHP', 'Swift', 'Kotlin', 'C#'];
const availabilityPool = ['full-time', 'part-time', 'weekends', 'occasional'];
const experiencePool = ['beginner', 'intermediate', 'expert'];
const projectTypePool = ['open-source', 'startup', 'enterprise', 'learning', 'hobby'];
const personaPool = ['logical-architect', 'creative-hacker', 'perfectionist', 'fast-learner', 'team-player', 'lone-wolf'];

const getRandom = (arr) => arr[Math.floor(Math.random() * arr.length)];
const getRandomMultiple = (arr, count) => {
  const shuffled = [...arr].sort(() => 0.5 - Math.random());
  return shuffled.slice(0, count);
};

async function seedProfiles() {
  console.log('Seeding 100 profiles...');
  for (let i = 1; i <= 100; i++) {
    const uid = `demo-user-${i}`;
    const name = `Developer ${i}`;
    const profile = {
      uid,
      displayName: name,
      email: `dev${i}@example.com`,
      photoURL: `https://i.pravatar.cc/150?u=${uid}`,
      bio: `I am developer #${i}, passionate about building amazing things.`,
      goals: `My goal is to master ${getRandom(skillsPool)} and contribute to ${getRandom(projectTypePool)} projects.`,
      skills: getRandomMultiple(skillsPool, 4),
      interests: getRandomMultiple(interestsPool, 3),
      preferredLanguages: getRandomMultiple(languagesPool, 2),
      availability: getRandom(availabilityPool),
      experienceLevel: getRandom(experiencePool),
      projectType: getRandom(projectTypePool),
      codingPersona: getRandom(personaPool)
    };

    try {
      await setDoc(doc(db, 'users', uid), profile);
      if (i % 10 === 0) console.log(`Seeded ${i} profiles...`);
    } catch (error) {
      console.error(`Error seeding profile ${i}:`, error);
    }
  }
  console.log('Seeding complete!');
}

seedProfiles();
