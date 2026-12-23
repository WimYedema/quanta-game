QuantaLevels.add("river", {
  "format": "quanta-grammar/1",
  "name": "River",
  "box": [0, 0, 32, 120],
  "play": {
    "hint": "You are part of the river. At the fork a field pushes Plus left, towards the exit, and Minus right, round the loop and back. Swipe up to become Plus before the fork.",
    "states": ["P", "M", "D"],
    "startState": "M",
    "startMass": 22,
    "needMass": 10,
    "plan": [[0.5, "P"]],
    "lines": [
      { "t": 0.6, "text": "Welcome, packet. I am the Conductor. You have one job: arrive. Everyone arrives." },
      { "t": 6, "text": "Swipe to change what you are. At the fork the field sends Plus left, towards the read-out. Go left." },
      { "at": "ready", "text": "Lovely. Wait for your stragglers, if you like. Every quantum counts." }
    ],
    "checkpoint": true
  },
  "floors": [
    {
      "id": "F1",
      "plain": true,
      "walls": [
        { "id": "wall-1", "pts": [[21.05, 82.5], [21.05, 110.5]], "weight": 0.7, "side": -1, "corners": [] }
      ],
      "currents": [
        { "id": "current-1", "pts": [[16, 119.5], [16, 107.5], [11.5, 95], [16, 84], [16, 72]], "width": 10, "speed": 8, "round": 7 },
        { "id": "current-2", "pts": [[16, 72], [7.5, 61.5], [7.5, 21.5]], "width": 9.5, "speed": 8, "round": 7, "for": "light", "other": 0.4 },
        { "id": "current-3", "pts": [[16, 72], [25, 61.5], [26, 112.5], [17, 116]], "width": 8.5, "speed": 8, "round": 7, "for": "heavy", "other": 0.85 }
      ],
      "flows": [],
      "items": [
        { "id": "start", "type": "start", "x": 16, "y": 117 },
        { "id": "field-1", "type": "zone", "as": "field", "x": 7.5, "y": 67.5, "w": 16, "h": 10, "dir": "left", "strength": 0.45 },
        { "id": "mass-1", "type": "mass", "pts": [[15, 0], [18, 0], [18, 65], [15, 65]] },
        { "id": "sink-1", "type": "zone", "as": "drain", "x": 25, "y": 85, "w": 2, "h": 2, "cap": 3 },
        { "id": "sink-2", "type": "zone", "as": "drain", "x": 24, "y": 100, "w": 2, "h": 2, "cap": 3 },
        { "id": "exit-1", "type": "zone", "as": "exit", "x": 0, "y": 18, "w": 15, "h": 10 }
      ]
    }
  ]
});
