// Built-in reference data.

export const MEALS = [['breakfast', 'Breakfast'], ['lunch', 'Lunch'], ['dinner', 'Dinner'], ['snack', 'Snacks']];

export const ACTIVITY = [
  [1.2, 'Mostly sitting', 'Desk job, little exercise'],
  [1.375, 'Lightly active', 'Training 1–3 days a week'],
  [1.55, 'Active', 'Training 3–5 days a week'],
  [1.725, 'Very active', 'Hard training 6–7 days a week'],
  [1.9, 'Athlete', 'Physical job plus hard training'],
];

export const GOALS = [
  ['cut', 'Lose fat', 'About 1 lb a week (−500 kcal)', -500],
  ['lean', 'Slow cut', 'About ½ lb a week (−250 kcal)', -250],
  ['maintain', 'Maintain', 'Hold your weight steady', 0],
  ['gain', 'Build muscle', 'Lean gain (+250 kcal)', 250],
];

// [name, serving, kcal, protein g, carbs g, fat g]
// Approximate values based on USDA FoodData Central. Good enough to start; edit or add your own.
const F = [
  ['Chicken breast, cooked', '4 oz (113 g)', 187, 35, 0, 4],
  ['Ground beef 90/10, cooked', '4 oz (113 g)', 200, 28, 0, 10],
  ['Salmon, cooked', '4 oz (113 g)', 233, 25, 0, 14],
  ['Tuna, canned in water', '3 oz (85 g)', 100, 22, 0, 1],
  ['Turkey deli meat', '2 oz (56 g)', 60, 10, 2, 1],
  ['Bacon, cooked', '2 slices', 86, 6, 0, 7],
  ['Egg, large', '1 egg', 72, 6, 0.4, 5],
  ['Egg whites', '1/2 cup (120 g)', 63, 13, 1, 0.2],
  ['Tofu, firm', '3 oz (85 g)', 70, 8, 2, 4],
  ['Greek yogurt, nonfat plain', '1 cup (227 g)', 130, 23, 9, 0.7],
  ['Cottage cheese, 2%', '1 cup (226 g)', 183, 24, 10, 5],
  ['Milk, whole', '1 cup', 149, 8, 12, 8],
  ['Milk, skim', '1 cup', 83, 8, 12, 0.2],
  ['Cheddar cheese', '1 oz (28 g)', 114, 7, 0.4, 9],
  ['Whey protein', '1 scoop (30 g)', 120, 24, 3, 1.5],
  ['Protein bar', '1 bar (60 g)', 210, 20, 22, 7],
  ['Oats, dry', '1/2 cup (40 g)', 150, 5, 27, 3],
  ['Granola', '1/4 cup (30 g)', 140, 3, 18, 6],
  ['White rice, cooked', '1 cup (158 g)', 205, 4, 45, 0.4],
  ['Brown rice, cooked', '1 cup (195 g)', 248, 6, 52, 2],
  ['Pasta, cooked', '1 cup (140 g)', 220, 8, 43, 1.3],
  ['Bread, whole wheat', '1 slice', 80, 4, 14, 1],
  ['Bagel, plain', '1 medium', 270, 10, 53, 1.5],
  ['Flour tortilla', '1 medium (45 g)', 140, 4, 24, 3.5],
  ['Potato, baked', '1 medium (173 g)', 161, 4, 37, 0.2],
  ['Sweet potato, baked', '1 medium (114 g)', 103, 2, 24, 0.2],
  ['Black beans, cooked', '1/2 cup (86 g)', 114, 8, 20, 0.5],
  ['Banana', '1 medium', 105, 1.3, 27, 0.4],
  ['Apple', '1 medium', 95, 0.5, 25, 0.3],
  ['Orange', '1 medium', 62, 1.2, 15, 0.2],
  ['Blueberries', '1 cup', 84, 1.1, 21, 0.5],
  ['Strawberries', '1 cup', 49, 1, 12, 0.5],
  ['Broccoli', '1 cup chopped', 31, 2.5, 6, 0.3],
  ['Spinach, raw', '2 cups', 14, 1.7, 2.2, 0.2],
  ['Mixed salad greens', '2 cups', 15, 1.2, 3, 0.2],
  ['Avocado', '1/2 fruit', 120, 1.5, 6, 11],
  ['Almonds', '1 oz (28 g)', 164, 6, 6, 14],
  ['Peanut butter', '2 tbsp (32 g)', 190, 7, 7, 16],
  ['Olive oil', '1 tbsp', 119, 0, 0, 13.5],
  ['Butter', '1 tbsp', 102, 0.1, 0, 11.5],
  ['Hummus', '2 tbsp', 70, 2, 4, 5],
  ['Pizza, cheese', '1 slice', 285, 12, 36, 10],
  ['Coffee, black', '1 cup', 2, 0.3, 0, 0],
  ['Orange juice', '1 cup', 112, 1.7, 26, 0.5],
  ['Soda', '12 oz can', 140, 0, 39, 0],
  ['Beer', '12 oz', 153, 1.6, 13, 0],
];
export const STARTER_FOODS = F.map(([name, serving, kcal, p, c, f]) => ({ name, serving, kcal, p, c, f, src: 'starter' }));

// inc = weight added (in lb) when auto progression suggests going up. 0 = bodyweight, add reps instead.
export const EXERCISES = [
  ['Chest', 'Bench press', 5], ['Chest', 'Incline bench press', 5], ['Chest', 'Dumbbell bench press', 5],
  ['Chest', 'Incline dumbbell press', 5], ['Chest', 'Machine chest fly', 5], ['Chest', 'Push-up', 0], ['Chest', 'Dips', 0],
  ['Back', 'Deadlift', 10], ['Back', 'Pull-up', 0], ['Back', 'Chin-up', 0], ['Back', 'Lat pulldown', 5],
  ['Back', 'Barbell row', 5], ['Back', 'Dumbbell row', 5], ['Back', 'Seated cable row', 5], ['Back', 'Face pull', 5],
  ['Shoulders', 'Overhead press', 5], ['Shoulders', 'Dumbbell shoulder press', 5], ['Shoulders', 'Lateral raise', 2.5], ['Shoulders', 'Rear delt fly', 2.5],
  ['Legs', 'Squat', 10], ['Legs', 'Front squat', 5], ['Legs', 'Romanian deadlift', 10], ['Legs', 'Leg press', 10],
  ['Legs', 'Bulgarian split squat', 5], ['Legs', 'Walking lunge', 5], ['Legs', 'Leg curl', 5], ['Legs', 'Leg extension', 5],
  ['Legs', 'Hip thrust', 10], ['Legs', 'Calf raise', 10],
  ['Arms', 'Barbell curl', 5], ['Arms', 'Dumbbell curl', 5], ['Arms', 'Hammer curl', 5],
  ['Arms', 'Tricep pushdown', 5], ['Arms', 'Skull crusher', 5], ['Arms', 'Overhead tricep extension', 5],
  ['Core', 'Sit-up', 0], ['Core', 'Plank (seconds)', 0], ['Core', 'Hanging leg raise', 0], ['Core', 'Cable crunch', 5], ['Core', 'Ab wheel', 0],
].map(([group, name, inc]) => ({ group, name, inc }));

export const DEFAULT_TEMPLATES = [
  { id: 'push-a', name: 'Push', items: [
    { name: 'Bench press', sets: 4, reps: 6 }, { name: 'Overhead press', sets: 3, reps: 8 },
    { name: 'Incline dumbbell press', sets: 3, reps: 10 }, { name: 'Lateral raise', sets: 3, reps: 12 },
    { name: 'Tricep pushdown', sets: 3, reps: 12 }] },
  { id: 'pull-a', name: 'Pull', items: [
    { name: 'Deadlift', sets: 3, reps: 5 }, { name: 'Pull-up', sets: 3, reps: 8 },
    { name: 'Barbell row', sets: 3, reps: 8 }, { name: 'Face pull', sets: 3, reps: 15 },
    { name: 'Dumbbell curl', sets: 3, reps: 12 }] },
  { id: 'legs-a', name: 'Legs', items: [
    { name: 'Squat', sets: 4, reps: 6 }, { name: 'Romanian deadlift', sets: 3, reps: 8 },
    { name: 'Leg press', sets: 3, reps: 10 }, { name: 'Leg curl', sets: 3, reps: 12 },
    { name: 'Calf raise', sets: 3, reps: 15 }] },
  { id: 'full-a', name: 'Full body', items: [
    { name: 'Squat', sets: 3, reps: 8 }, { name: 'Bench press', sets: 3, reps: 8 },
    { name: 'Barbell row', sets: 3, reps: 8 }, { name: 'Overhead press', sets: 2, reps: 10 },
    { name: 'Plank (seconds)', sets: 3, reps: 45 }] },
];

// ---------- Air Force Pararescue prep ----------
export const PJ_TEMPLATES = [
  { id: 'pj-upper-a', name: 'Upper A', items: [
    { name: 'Pull-up', sets: 4, reps: 8 }, { name: 'Bench press', sets: 3, reps: 8 },
    { name: 'Barbell row', sets: 3, reps: 8 }, { name: 'Overhead press', sets: 3, reps: 8 },
    { name: 'Push-up', sets: 3, reps: 20 }] },
  { id: 'pj-lower', name: 'Lower + core', items: [
    { name: 'Squat', sets: 4, reps: 6 }, { name: 'Romanian deadlift', sets: 3, reps: 8 },
    { name: 'Bulgarian split squat', sets: 3, reps: 8 }, { name: 'Calf raise', sets: 3, reps: 15 },
    { name: 'Sit-up', sets: 3, reps: 25 }, { name: 'Plank (seconds)', sets: 3, reps: 60 }] },
  { id: 'pj-upper-b', name: 'Upper B (test style)', items: [
    { name: 'Pull-up', sets: 5, reps: 6 }, { name: 'Push-up', sets: 5, reps: 20 },
    { name: 'Sit-up', sets: 5, reps: 20 }, { name: 'Dumbbell row', sets: 3, reps: 10 },
    { name: 'Dumbbell shoulder press', sets: 3, reps: 10 }] },
];

// ---------- Swimming ----------
export const STROKES = ['Free', 'Side', 'Breast', 'Back', 'Fly', 'IM', 'Kick', 'Dolphin kick', 'Underwater', 'Tread', 'Choice'];
export const GEAR = ['Bifins', 'Dive fins', 'Short fins', 'Monofin', 'Mask', 'Snorkel', 'Board', 'Paddles', 'Pull buoy'];
export const POOLS = [['25y', '25 yd'], ['25m', '25 m'], ['50m', '50 m']];

// Distances are in the pool's unit (yards for a 25 yd pool). interval is seconds per rep.
export const SWIM_TEMPLATES = [
  { id: 'swim-500', name: '500 m test prep', items: [
    { reps: 1, dist: 300, stroke: 'Free', gear: [], note: 'Easy warm-up' },
    { reps: 4, dist: 100, stroke: 'Side', gear: [], interval: 150, note: 'Long glide, strong scissor kick' },
    { reps: 10, dist: 50, stroke: 'Breast', gear: [], interval: 60, note: 'At your 500 goal pace' },
    { reps: 2, dist: 25, stroke: 'Underwater', gear: [], interval: 180, note: 'Technique only. Full rest between.', underwater: true },
    { reps: 1, dist: 550, stroke: 'Side', gear: [], note: 'Test practice: 22 lengths is about 500 m' },
    { reps: 1, dist: 200, stroke: 'Choice', gear: [], note: 'Cool-down' }] },
  { id: 'swim-fins', name: 'Fin swim', items: [
    { reps: 1, dist: 300, stroke: 'Free', gear: [], note: 'Warm-up' },
    { reps: 1, dist: 200, stroke: 'Kick', gear: ['Bifins'], note: 'Easy, on your side, no board' },
    { reps: 8, dist: 50, stroke: 'Kick', gear: ['Bifins'], interval: 60, note: 'Long kicks from the hip' },
    { reps: 1, dist: 500, stroke: 'Kick', gear: ['Dive fins', 'Mask'], note: 'Continuous. Add about 100 a week toward 1,650 yd (1,500 m).' },
    { reps: 1, dist: 200, stroke: 'Choice', gear: [], note: 'Cool-down, no fins' }] },
  { id: 'swim-intervals', name: 'Intervals + water confidence', items: [
    { reps: 1, dist: 400, stroke: 'Free', gear: [], note: 'Warm-up' },
    { reps: 6, dist: 100, stroke: 'Free', gear: [], interval: 105, note: 'Hold the same time on each' },
    { reps: 4, dist: 50, stroke: 'Breast', gear: [], interval: 60 },
    { reps: 1, dist: 0, minutes: 5, stroke: 'Tread', gear: [], note: 'Tread 5 min, hands out of the water for the last minute' },
    { reps: 1, dist: 200, stroke: 'Choice', gear: [], note: 'Cool-down' }] },
];

// ---------- Running ----------
export const RUN_TYPES = ['Easy', 'Tempo', 'Intervals', 'Long', '1.5-mile test'];

// ---------- IFT (formerly PAST). Minimums vary by source: the user should confirm with a recruiter. ----------
export const IFT_EVENTS = [
  { key: 'uw', label: '2 × 25 m underwater', kind: 'pass' },
  { key: 'swim', label: '500 m surface swim', kind: 'time', min: 900, target: 600 },
  { key: 'run', label: '1.5-mile run', kind: 'time', min: 610, target: 540 },
  { key: 'pullups', label: 'Pull-ups', kind: 'reps', min: 10, target: 20 },
  { key: 'pushups', label: 'Push-ups', kind: 'reps', min: 52, target: 80 },
  { key: 'situps', label: 'Sit-ups', kind: 'reps', min: 54, target: 80 },
];

// ---------- Videos ----------
export const VIDEO_TAGS = ['Dryland', 'Core', 'Mobility', 'Legs', 'Upper body', 'Cardio', 'Swim technique', 'Recovery'];
export const VIDEO_SEARCHES = [
  'swimmer dryland core workout 20 minutes', 'ankle mobility for swimming with fins', 'hip flexor strength for kicking dryland',
  'pull-up progression workout', 'pararescue PAST prep workout', 'sidestroke technique', 'breaststroke technique', 'mobility routine for swimmers',
];

// ---------- Starter week (Mon to Sun): 3 lift + 3 swim, runs paired with lifting ----------
export const DEFAULT_PLAN = [
  [{ kind: 'lift', ref: 'pj-upper-a' }, { kind: 'run', runType: 'Easy', note: '2 miles easy' }],
  [{ kind: 'swim', ref: 'swim-500' }],
  [{ kind: 'lift', ref: 'pj-lower' }],
  [{ kind: 'swim', ref: 'swim-fins' }],
  [{ kind: 'lift', ref: 'pj-upper-b' }, { kind: 'run', runType: 'Intervals', note: '4 × 400 m at goal pace, 2 min rest' }],
  [{ kind: 'swim', ref: 'swim-intervals' }, { kind: 'video', tag: 'Mobility' }],
  [{ kind: 'rest' }, { kind: 'video', tag: 'Recovery' }],
];
export const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
