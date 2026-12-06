export const experienceTemplates = [
  {
    id: 'empty',
    name: 'Blank world',
    description: 'Start with an empty scene and shape it your way.',
    genre: 'Building',
    title: 'Untitled World',
    summary: 'A new world made in Golast Studio.',
    parts: [],
    accent: 'from-slate-500/30 to-slate-800/20',
  },
  {
    id: 'parkour',
    name: 'Skyline obby',
    description: 'A floating obstacle course with checkpoints and a finish.',
    genre: 'Obby',
    title: 'Skyline Obby',
    summary: 'Jump across a bright trail of floating platforms to reach the finish.',
    parts: [
      { name: 'Start', shape: 'block', x: 0, y: 0, z: 0, scaleX: 6, scaleY: 1, scaleZ: 6, color: '#67b889' },
      { name: 'First Jump', shape: 'block', x: 0, y: 1.5, z: -5, scaleX: 3, scaleY: 1, scaleZ: 3, color: '#67aee8' },
      { name: 'Checkpoint', shape: 'block', x: 2, y: 3, z: -10, scaleX: 3, scaleY: 1, scaleZ: 3, color: '#f0b85c' },
      { name: 'Finish', shape: 'sphere', x: 0, y: 5, z: -15, scaleX: 2, scaleY: 2, scaleZ: 2, color: '#e77fa7' },
    ],
    accent: 'from-sky-400/35 to-violet-500/20',
  },
  {
    id: 'island',
    name: 'Meadow island',
    description: 'A small green island with a home, trees, and a pond.',
    genre: 'Roleplay',
    title: 'Meadow Island',
    summary: 'Explore a peaceful island, visit the little home, and find the pond.',
    parts: [
      { name: 'Island', shape: 'block', x: 0, y: -0.5, z: 0, scaleX: 18, scaleY: 2, scaleZ: 18, color: '#5d8a6c' },
      { name: 'Home', shape: 'block', x: -3, y: 2, z: -2, scaleX: 4, scaleY: 4, scaleZ: 4, color: '#d8a56c' },
      { name: 'Oak Canopy', shape: 'sphere', x: 4, y: 3, z: 2, scaleX: 4, scaleY: 4, scaleZ: 4, color: '#77b978' },
      { name: 'Pond', shape: 'sphere', x: 2, y: 0.5, z: -5, scaleX: 5, scaleY: 0.35, scaleZ: 4, color: '#63b6db' },
    ],
    accent: 'from-emerald-400/35 to-amber-500/20',
  },
  {
    id: 'space',
    name: 'Orbit outpost',
    description: 'Build around a glowing planet with floating stations.',
    genre: 'Adventure',
    title: 'Orbit Outpost',
    summary: 'Explore a tiny outpost among colorful planets and floating platforms.',
    parts: [
      { name: 'Home Station', shape: 'block', x: 0, y: 0, z: 0, scaleX: 6, scaleY: 1, scaleZ: 6, color: '#8797ac' },
      { name: 'Blue Planet', shape: 'sphere', x: 6, y: 3, z: -5, scaleX: 5, scaleY: 5, scaleZ: 5, color: '#638ee8' },
      { name: 'Satellite', shape: 'sphere', x: -5, y: 2, z: -4, scaleX: 2, scaleY: 2, scaleZ: 2, color: '#e78f7c' },
      { name: 'Dock', shape: 'block', x: 0, y: 1, z: -6, scaleX: 3, scaleY: 0.75, scaleZ: 3, color: '#c6a9e8' },
    ],
    accent: 'from-indigo-400/35 to-fuchsia-500/20',
  },
]

export function getExperienceTemplate(templateId) {
  return experienceTemplates.find((template) => template.id === templateId) ?? experienceTemplates[0]
}

export function createTemplateParts(template) {
  return template.parts.map((part) => ({ ...part, id: crypto.randomUUID() }))
}
