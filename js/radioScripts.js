// What the radio says between songs: a DJ on each station, adverts for Sunreach Bay's (made-up) businesses and
// news flashes that pick up on what the player has been doing. All original writing. Lines are spoken by the
// browser's speech voices; a recorded read can replace any of them through assets/voice/lines.json, keyed
// "<who>|<text>" like the mission lines (the who is the DJ's name, 'Ad' or 'News').
// {time} becomes this morning / this afternoon / tonight, {place} the district the player is driving through.

export const DJS = [
  { who: 'Marisol Vega', sex: 'f', pitch: 1.08, rate: 1.06, station: 'Sunreach FM',
    intro: [
      'Sunreach FM, ninety-nine point one. Marisol Vega with you {time}, and the bay is looking good from up here.',
      'You are locked in to Sunreach FM. If you are stuck in traffic in {place}, turn it up and pretend it is a parade.',
      'Marisol here. Somebody just texted the studio to say the ferris wheel is stuck again. Wave to them, people.',
      'That one goes out to everybody on Bayfront Avenue doing nineteen in a twenty-five. You know who you are.',
      'Sunreach FM. More hits, fewer opinions, and absolutely no jazz flute. That is a promise.',
      'Sunreach Bay {time}, and I have had four coffees already. Let us go.',
    ],
    outro: ['Here is another one. Windows down.', 'Back to the music. Stay pretty, Sunreach.', 'Keep it on Sunreach FM.', 'This next one is a request from a very persistent man called Gary.'] },
  { who: 'Theo Lane', sex: 'm', pitch: .88, rate: .9, station: 'Low Tide Radio',
    intro: [
      'Low Tide Radio. Theo Lane. Breathe in. Breathe out. Now check your mirrors.',
      'Low Tide Radio {time}. The tide is going out, and so, honestly, am I. Not literally. I am at work.',
      'Low Tide Radio, for when the city is too loud and the beach is too far.',
      'If you are driving through {place} right now, slow down a little. Nothing out there is as urgent as it says it is.',
      'I watched a pelican steal a sandwich off the pier this morning. Respect, I guess.',
    ],
    outro: ['Here is something slow.', 'Easy does it. Low Tide Radio.', 'Let this one wash over you.'] },
  { who: 'DJ Kilo', sex: 'm', pitch: .78, rate: 1.0, station: 'Ironworks 104',
    intro: [
      'Ironworks one oh four. No talking. Mostly.',
      'Kilo on the decks. The furnace is hot and so is the kick drum.',
      'Ironworks one oh four. If you can hear this in {place}, your speakers are too quiet.',
      'Ironworks one oh four, {time}. The shift is changing and the bass is clocking in with it.',
    ],
    outro: ['Back in the mix.', 'Ironworks one oh four.', 'Turn it up.'] },
];

export const ADS = [
  'Hungry? Big Wave Burgers. Two patties, one wave of sauce, and a seagull-proof bag. Big Wave Burgers, on the strand and on your way home.',
  'Solara sunscreen, S P F fifty. Because the sun in Sunreach Bay is not a suggestion. Solara. Look good. Peel less.',
  'Kestrel Motors summer clear-out! Every car on the lot must go, including the one that might be haunted. Kestrel Motors, Midtown.',
  'Coral Strand Realty. You cannot afford a beach house. But you could afford to look at one. Open houses every Sunday.',
  'Cracked screen? Fix-It Phones fixes it in an hour, or the next hour is free. Fix-It Phones. We have seen worse.',
  'Moving house? Bayline Movers. We lift, we drive, we only drop things occasionally. Bayline Movers, local and long distance.',
  'Ocean Dry Cleaning. Sand in your suit again? We have a machine for that. Ocean Dry Cleaning, Downtown.',
  'Coastline Produce. Fresh from the valley every morning, on your table by lunch. Eat something green, Sunreach.',
  'Sunreach Transit. The twelve loop, every ten minutes, rain or shine. Leave the driving to someone who signed up for it.',
  'Sunreach Pharmacy, open late. For headaches, sunburn, and whatever happened on Saturday.',
];

// news: {place} is where the trouble was; these play when the player has been noticed by the police
export const NEWS = {
  chase: ['News on the hour. Police are in pursuit of a vehicle through {place}. Drivers are asked to pull over and let them pass.',
    'Traffic and travel. Expect delays around {place}, where officers are dealing with what a spokesperson called a situation.',
    'Breaking news. Reports of a reckless driver in {place}. Witnesses describe the driving as confident, but not good.'],
  fire: ['Sunreach Bay Fire Department are attending a vehicle fire in {place}. Smoke is visible across the district. Avoid the area if you can.'],
  calm: ['Traffic and travel. Everything is moving on the coast road, and the twelve loop is running on time. Enjoy it while it lasts.',
    'Weather. Clear skies over the bay, a little haze over Ironworks, and a breeze off the water later. Lovely.',
    'Local news. The city council has voted again on whether to fix the potholes on Marigold Street. They voted to discuss it again.'],
};
