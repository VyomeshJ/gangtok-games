// Each case has five candidates and four independent ways to narrow the field.
export const cases = [
  {
    title: 'The runaway cake',
    story:
      'A birthday cake vanished at noon. One of these helpers carried it up to the roof. Who saved the surprise?',
    suspects: ['Dawa · bicycle', 'Maya · scooter', 'Nima · van', 'Ari · on foot', 'Tara · taxi'],
    clues: [
      'At noon, the only person without wheels was pouring tea downstairs.',
      'The taxi and its driver were stuck on the way here.',
      'The cyclist was outside fixing a flat tyre.',
      'The helper with four wheels who made it here was still unloading flour.',
    ],
    answer: 1,
    hint: 'Cross out both four-wheel vehicles, then the cyclist and the walker.',
    why: 'Maya took the cake upstairs. The taxi never arrived, the van was still unloading and both Ari and Dawa had alibis. The candles are lit!',
  },
  {
    title: 'The umbrella mix-up',
    story:
      'Someone took the café’s enormous yellow umbrella by mistake. Which luggage tag should we send a message to?',
    suspects: ['12 · red bag', '15 · blue bag', '18 · red bag', '21 · green bag', '24 · blue bag'],
    clues: [
      'The red bags both left before the rain. The umbrella was still here then.',
      'The owner of the green bag brought a raincoat and took no umbrella.',
      'One blue bag was collected by a courier.',
      'The courier’s tag number was even.',
    ],
    answer: 1,
    hint: 'Look at the two blue bags. Which tag could not belong to the courier?',
    why: 'Tag 24 went with the courier. Of the two blue bags only 15 is left. A minute later the umbrella comes bobbing back up the lane.',
  },
  {
    title: 'A tune through the wall',
    story:
      'A musician is practising for a secret concert. Which room is the music coming from? The first digit is the floor.',
    suspects: ['101 · guitar', '102 · flute', '201 · flute', '202 · drum', '203 · guitar'],
    clues: [
      'The sound came from above the first floor.',
      'The drum skin is out for repair.',
      'The two flute players swapped their instruments for books this afternoon.',
      'One guitarist is on each floor. The one downstairs is asleep.',
    ],
    answer: 4,
    hint: 'Look upstairs for an instrument with strings.',
    why: 'Only room 203 has a guitar upstairs. The last note fades as the café lights up for the show.',
  },
  {
    title: 'The foggy photograph',
    story:
      'We found an unsigned print of a rainbow over the hills. Who took it? Each bag tag lists a camera and the time its owner arrived.',
    suspects: [
      'Jo · film · 8 am',
      'Bina · digital · 9 am',
      'Tenzin · film · 10 am',
      'Sam · film · 11 am',
      'Pema · digital · 8 am',
    ],
    clues: [
      'The rainbow was gone by 10:30 am.',
      'The lab developed this print straight from a roll of film.',
      'One photographer left before the rainbow appeared.',
      'The early departure used film and arrived before 9 am.',
    ],
    answer: 2,
    hint: 'Compare the three film photographers. One left too early and one arrived too late.',
    why: 'Jo had left and Sam was still on the way. Tenzin caught the rainbow just before the fog rolled back in.',
  },
  {
    title: 'A tiny night visitor',
    story:
      'Something curled up on the café cushion overnight. Identify our visitor from the tracks the caretaker found.',
    suspects: [
      'Cat · paws',
      'Sparrow · claws',
      'Puppy · paws',
      'Mouse · tiny feet',
      'Rabbit · long feet',
    ],
    clues: [
      'There were four feet in each set of prints.',
      'No long back feet or hopping marks were visible.',
      'The prints were wider than a coin. The mouse’s feet are smaller.',
      'The puppy slept in a locked room across town all night.',
    ],
    answer: 0,
    hint: 'Only two visitors leave paw prints like these. Which one was away?',
    why: 'The prints match the cat. A very sleepy head pokes out of a stack of blankets behind the counter.',
  },
  {
    title: 'The anonymous tip',
    story:
      'A customer left a thank-you note inside a menu. The waiter remembers the table but has mixed up the orders. Who wrote it?',
    suspects: [
      'Rin · tea · window',
      'Dev · cocoa · door',
      'Noor · tea · door',
      'Pal · coffee · window',
      'Ira · cocoa · window',
    ],
    clues: [
      'The writer watched rain roll down the glass from a window table.',
      'The note was written after all the tea drinkers left.',
      'One window customer was busy on a call until closing and wrote nothing.',
      'The caller was the only person who ordered coffee.',
    ],
    answer: 4,
    hint: 'Eliminate the two door seats. The tea drinker and the caller cannot be the writer.',
    why: 'Ira had cocoa by the window. The note reads “You made a rainy afternoon feel like home.”',
  },
  {
    title: 'Last ride down',
    story:
      'A parcel of warm scarves left on the ropeway. Which cabin was carrying it? These are all the departures.',
    suspects: [
      'A · 2:00 · red',
      'B · 2:10 · blue',
      'C · 2:20 · red',
      'D · 2:30 · blue',
      'E · 2:40 · red',
    ],
    clues: [
      'The parcel was still being wrapped at 2:05.',
      'It reached the bottom before 2:40.',
      'The porter remembers loading a blue cabin.',
      'Both the repair crew and the parcel went after 2:05. The crew booked the entire 2:10 cabin.',
    ],
    answer: 3,
    hint: 'There were only two blue cabins. The earlier one was for repairs.',
    why: 'Cabin D was the second blue departure. Four warm scarves are waiting at the lower station.',
  },
  {
    title: 'Which tin is singing?',
    story:
      'A wind-up music box is hidden inside one tea tin. Find it before the tune ends in our story.',
    suspects: [
      'Mint · round · high',
      'Ginger · square · low',
      'Rose · round · low',
      'Lemon · square · high',
      'Peach · square · low',
    ],
    clues: [
      'The sound is below the top shelf.',
      'The box has sharp corners and fits only in a square tin.',
      'One of the two low square tins has never been opened.',
      'The unopened tin smells of peaches.',
    ],
    answer: 1,
    hint: 'Of the square tins on the lower shelf, which has been opened?',
    why: 'The peach tin is sealed. Under the lid of the ginger tin, a little brass bird spins to the music.',
  },
]
export const riddles = [
  'I have a tongue and a voice, but no mouth. Ring me.',
  'I am a tiny house you can fold into a bag and sleep in.',
  'My green needles stay on my branches through winter.',
  'At noon I shine high in the sky and warm your face.',
  'I might look like a crescent tonight. I orbit the Earth.',
  'Hold me by my handle and sip something hot.',
  'My teeth turn in a lock to open a door.',
  'I grow on a branch and flutter down in autumn.',
  'I twinkle at night and have five points on this map.',
]
export const destinations = [
  [
    'LAKE',
    'The hills have a mirror where little boats float.',
    'The water is still enough to see the clouds under your feet.',
  ],
  [
    'NEST',
    'A tiny home of twigs waits up in a tree.',
    'A paper bird is sitting on a little stack of postcards.',
  ],
  [
    'PARK',
    'Find a green space with swings and a bench.',
    'A picnic basket waits under a tree with four cups of tea.',
  ],
  [
    'CAFE',
    'The last stop smells of coffee and fresh cake.',
    'Four hot drinks are waiting beside the window.',
  ],
  [
    'PEAK',
    'Look for the very top of a mountain.',
    'The clouds part and the whole valley comes into view.',
  ],
  [
    'FORT',
    'Follow the old stone walls to a guarded gate.',
    'A ribbon on the gate marks a hidden lookout over the hills.',
  ],
  [
    'CAVE',
    'A dark opening in the rock. Shout and hear an echo.',
    'Your four voices echo back like a little choir.',
  ],
  [
    'CAMP',
    'Spend a night outdoors in a tent.',
    'A lantern lights up four sleeping bags under the stars.',
  ],
]
export const seeds = [
  'A cat in a teacup',
  'A cloud wearing boots',
  'A dancing carrot',
  'A snail on a skateboard',
  'A bear holding a balloon',
  'A flying umbrella',
  'A fish with glasses',
  'A mountain eating noodles',
  'A sleepy sun',
  'A banana on a bicycle',
  'A cake with a moustache',
  'A dog taking a selfie',
  'A flower in a shoe',
  'A penguin with a suitcase',
  'A happy dumpling',
  'A teapot on wheels',
  'A rabbit in a taxi',
  'A star playing a drum',
  'An elephant with a kite',
  'A bird in a woolly hat',
  'A frog on a pizza',
  'A two-headed snowman',
  'A butterfly carrying a key',
  'A tree wearing a scarf',
]
