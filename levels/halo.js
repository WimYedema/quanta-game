QuantaLevels.add("halo", {
  "format": "quanta-grammar/1",
  "name": "Halo",
  "box": [0, 0, 32, 140],
  "play": {
    "hint": "Radiation flips the charge of a few particles: they go their own way until you take on their state. Only Plus reaches the exit at the fork, and you must bring 17. Dense is immune, but what if you cross it as Minus?",
    "states": ["P", "M", "D"],
    "startState": "P",
    "startMass": 22,
    "needMass": 17,
    "plan": [[0.5, "M"], [8.5, "P"]],
    "lines": [
      { "t": 0.6, "text": "A little noise in this sector. It flips a few of you. They will want to go their own way." },
      { "t": 5, "text": "Cross it as the opposite of what you need, and the flipped ones come home when you change." },
      { "at": "ready", "text": "The ones that went their own way are reclaimed. That is what reclaiming is for." }
    ],
    "checkpoint": true
  },
  "floors": [
    {
      "id": "F1",
      "plain": true,
      "walls": [
        { "id": "wall-1", "pts": [[10.15, 80], [10.15, 134]], "weight": 0.7, "side": -1, "corners": [] },
        { "id": "wall-2", "pts": [[21.15, 80], [21.15, 134]], "weight": 0.7, "side": -1, "corners": [] }
      ],
      "currents": [
        { "id": "current-1", "pts": [[16, 139.5], [16, 70.5]], "width": 10, "speed": 8 },
        { "id": "current-2", "pts": [[16, 70.5], [7.5, 60], [7.5, 21.5]], "width": 9.5, "speed": 8, "round": 7 },
        { "id": "current-3", "pts": [[16, 70.5], [25.5, 60], [26.25, 133.5], [17, 137]], "width": 8.5, "speed": 8, "round": 7 }
      ],
      "flows": [],
      "items": [
        { "id": "start", "type": "start", "x": 16, "y": 137 },
        { "id": "radiation-1", "type": "zone", "as": "radiation", "x": 10.85, "y": 73.5, "w": 10.3, "h": 44, "rate": 2.5 },
        { "id": "field-1", "type": "zone", "as": "field", "x": 7.5, "y": 65, "w": 16, "h": 10, "dir": "left", "strength": 0.6 },
        { "id": "mass-1", "type": "mass", "pts": [[15, 0], [18, 0], [18, 63], [15, 63]] },
        { "id": "sink-1", "type": "zone", "as": "drain", "x": 25.25, "y": 95, "w": 2, "h": 2, "cap": 3 },
        { "id": "exit-1", "type": "zone", "as": "exit", "x": 0, "y": 18, "w": 15, "h": 10 }
      ]
    }
  ]
});
