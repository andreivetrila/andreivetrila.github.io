export const profile = {
  name: 'Andrei Vetrila',
  first: 'Andrei',
  last: 'Vetrila',
  role: 'CS student · AI / ML / Data',
  location: 'Bucharest, Romania',
  email: 'wiseandrei44@proton.me',
  github: 'https://github.com/WiseAndrei4',
  githubHandle: 'WiseAndrei4',
  linkedin: 'https://www.linkedin.com/in/vetrila-andrei-a36b34332',
  cv: 'Andrei_Vetrila_CV.pdf',
};

export type Project = {
  id: string;
  index: string;
  title: string;
  kicker: string;
  stack: string[];
  blurb: string;
  points: string[];
  repo?: string;
  demo?: string;
  metric?: { value: string; label: string };
};

export const projects: Project[] = [
  {
    id: 'study-assistant',
    index: '01',
    title: 'Hybrid Search & Reranking Engine',
    kicker: 'Information Retrieval',
    stack: ['C++', 'Python', 'PyTorch', 'HNSW', 'BM25'],
    blurb:
      'A search engine for technical notes, built from the index up. Dense embeddings and BM25 retrieve the candidates, then a neural reranker orders them.',
    points: [
      'HNSW vector index written from scratch in C++, with disk persistence and Python bindings.',
      'Hybrid retrieval: dense PyTorch embeddings plus BM25 keyword search, followed by a neural reranker.',
      'Local math OCR, so images of formulas can be indexed too.',
      'A benchmarking interface for recall, latency and throughput.',
    ],
    repo: 'https://github.com/WiseAndrei4/Study-Assistant',
    demo: '#lab-hnsw',
    metric: { value: 'O(log n)', label: 'greedy search over a layered small-world graph' },
  },
  {
    id: 'connect-four',
    index: '02',
    title: 'Reinforcement Learning Connect Four',
    kicker: 'Reinforcement Learning',
    stack: ['Python', 'NumPy', 'Q-learning', 'Minimax'],
    blurb:
      'Q-learning from first principles, with no RL libraries. Tabular and feature-based agents learn Connect Four through self-play.',
    points: [
      'Tabular and feature-based (linear function approximation) Q-learning, both implemented from scratch.',
      'Agents trained and evaluated through self-play.',
      'Benchmarked against a Minimax decision-tree baseline.',
    ],
    repo: 'https://github.com/WiseAndrei4/Reinforcement-Learning-Connect-Four',
    demo: '#lab-c4',
    metric: { value: '0', label: 'high-level RL libraries used' },
  },
  {
    id: 'ftc',
    index: '03',
    title: 'Autonomous Robotics Software',
    kicker: 'FTC Robotics · 2 seasons',
    stack: ['Java', 'OpenCV', 'Path planning'],
    blurb:
      'Robot control software for a FIRST Tech Challenge team, combining computer vision with trajectory planning for the autonomous period.',
    points: [
      'Java control code with OpenCV vision pipelines.',
      'Trajectory path-plotting for autonomous routines.',
      'Contributed to team awards in both seasons and qualified once for the National Competition.',
    ],
    metric: { value: '2', label: 'seasons · Sep 2022 to Nov 2024' },
  },
  {
    id: 'kmeans',
    index: '04',
    title: 'K-Means Compression & Mosaic Generator',
    kicker: 'Computer Vision · Unsupervised',
    stack: ['Python', 'Pillow', 'k-means'],
    blurb:
      'Colour quantization with k-means written from scratch, plus a photo-mosaic generator that matches tiles by colour distance.',
    points: [
      'k-means clustering from scratch for colour quantization.',
      'Image file sizes reduced by about 70%.',
      'Photo-mosaic generator that picks tiles by colour distance.',
    ],
    repo: 'https://github.com/WiseAndrei4',
    demo: '#lab-kmeans',
    metric: { value: '−70%', label: 'image file size' },
  },
];

export const skills = {
  rows: ['Python', 'C++', 'Java', 'PyTorch', 'NumPy', 'scikit-learn', 'OpenCV', 'Pillow', 'CMake', 'Git', 'Linux'],
  cols: ['Search Engine', 'RL Connect Four', 'FTC Robotics', 'K-Means', 'Olympiads'],
  // attention weights: how much each tool "attends" to each piece of work (0 = not used)
  w: [
    [0.9, 1.0, 0, 1.0, 0.9],
    [1.0, 0, 0, 0, 1.0],
    [0, 0, 1.0, 0, 0],
    [1.0, 0, 0, 0, 0.5],
    [0.5, 1.0, 0, 0.6, 0.7],
    [0, 0, 0, 0, 0.8],
    [0, 0, 1.0, 0, 0],
    [0, 0, 0, 1.0, 0],
    [0.9, 0, 0, 0, 0],
    [0.8, 0.8, 0.8, 0.8, 0],
    [0.8, 0.5, 0, 0.4, 0.6],
  ],
};

export const interests = [
  'Machine Learning',
  'Information Retrieval',
  'Computer Vision',
  'Reinforcement Learning',
  'Data Science',
  'Competitive Programming',
  'Weightlifting',
  'Mountaineering',
  'Travel',
];
