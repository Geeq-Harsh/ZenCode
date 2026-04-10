import { GoogleGenAI } from "@google/genai";
import { UserProfile, Project } from '../types';

export class MatchingService {
  private ai: any;

  constructor() {
    this.ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  }

  async findMatches(userProfile: UserProfile, availableProjects: Project[]): Promise<Project[]> {
    if (availableProjects.length === 0) return [];

    const prompt = `
      As an expert project matcher, analyze the following user profile and list of projects.
      Return a JSON array of project IDs that best match the user's skills, expertise, and preferences.
      
      CRITICAL: You MUST find at least 5 matches if there are enough projects available. Be flexible with matches - if a project requires "React" and the user knows "JavaScript", that's a good match. If the project focus matches the user's focus, that's a strong match.
      
      Rank them by relevance.

      User Profile:
      - Skills: ${userProfile.skills?.join(', ')}
      - Expertise: ${userProfile.expertise}
      - Experience Level: ${userProfile.experienceLevel}
      - Project Focus: ${userProfile.projectType}
      - Coding Persona: ${userProfile.codingPersona}
      - Preferred Languages: ${userProfile.preferredLanguages?.join(', ')}
      - Availability: ${userProfile.availability}
      - Interests: ${userProfile.interests?.join(', ')}
      - Goals: ${userProfile.goals}
      - Likes: ${userProfile.likes?.join(', ')}
      - Dislikes: ${userProfile.dislikes?.join(', ')}
      - Bio: ${userProfile.bio}

      Available Projects:
      ${availableProjects.map(p => `- ID: ${p.id}, Title: ${p.title}, Description: ${p.description}, Required Skills: ${p.requiredSkills?.join(', ')}`).join('\n')}

      Return ONLY the JSON array of IDs. Example: ["id1", "id2"]
    `;

    try {
      const response = await this.ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
        },
      });

      const matchedIds = JSON.parse(response.text || "[]");
      return availableProjects.filter(p => matchedIds.includes(p.id));
    } catch (error) {
      console.error("Matching Error:", error);
      return [];
    }
  }

  async findCollaborators(project: Project, availableUsers: UserProfile[]): Promise<UserProfile[]> {
    if (availableUsers.length === 0) return [];

    const prompt = `
      As an expert talent scout, analyze the following project and list of developers.
      Return a JSON array of User UIDs that would be the best collaborators for this project based on skills, experience, and persona.
      
      CRITICAL: You MUST find at least 5 matches if there are enough developers available.
      
      Rank them by relevance.

      Project Details:
      - Title: ${project.title}
      - Description: ${project.description}
      - Language: ${project.language}
      - Required Skills: ${project.requiredSkills?.join(', ')}

      Available Developers:
      ${availableUsers.map(u => `- UID: ${u.uid}, Name: ${u.displayName}, Skills: ${u.skills?.join(', ')}, Persona: ${u.codingPersona}, Experience: ${u.experienceLevel}`).join('\n')}

      Return ONLY the JSON array of UIDs. Example: ["uid1", "uid2"]
    `;

    try {
      const response = await this.ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
        },
      });

      const matchedUids = JSON.parse(response.text || "[]");
      return availableUsers.filter(u => matchedUids.includes(u.uid));
    } catch (error) {
      console.error("Collaborator Matching Error:", error);
      return [];
    }
  }
}

export const matchingService = new MatchingService();
