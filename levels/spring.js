QuantaLevels.add("spring", {
  "format": "quanta-grammar/1",
  "name": "Spring",
  "box": [0, 0, 32, 145],
  "play": {
    "hint": "You are too small to finish (save 16). The spring feeds you, but only while you are Minus. Then the drains: Dense passes over them. At the fork the field sends Plus left to the exit; anything else goes round again, past the spring.",
    "states": ["P", "M", "D"],
    "startState": "P",
    "startMass": 14,
    "needMass": 16,
    "plan": [[0.5, "M"], [5, "D"], [9.5, "P"]],
    "lines": [
      { "t": 0.6, "text": "You are a little thin. The spring will top you up, if you are Minus." },
      { "at": "ready", "text": "Topped up. Do not get attached to the extra." }
    ],
    "checkpoint": true
  },
  "floors": [
    {
      "id": "F1",
      "plain": true,
      "walls": [
        { "id": "wall-1", "pts": [[10.65, 72.5], [10.65, 140]], "weight": 0.7, "side": -1, "corners": [] },
        { "id": "wall-2", "pts": [[20.65, 72.5], [20.65, 140]], "weight": 0.7, "side": -1, "corners": [] },
        { "id": "wall-3", "pts": [[18, 50], [32, 50]], "weight": 1.5, "side": 1, "corners": [] }
      ],
      "currents": [
        { "id": "current-1", "pts": [[16, 144.5], [16, 130], [16, 66.5]], "width": 9, "speed": 8, "round": 6 },
        { "id": "current-2", "pts": [[16, 66.5], [7, 56], [7, 21.5]], "width": 9, "speed": 8, "round": 7, "for": "light", "other": 0.4 },
        { "id": "current-3", "pts": [[16, 66.5], [25.5, 56], [26.5, 135], [16.5, 139]], "width": 8, "speed": 8, "round": 7.5, "for": "heavy", "other": 0.85 }
      ],
      "flows": [],
      "items": [
        { "id": "start", "type": "start", "x": 16, "y": 142 },
        { "id": "spring-1", "type": "zone", "as": "source", "x": 11.5, "y": 107.5, "w": 9, "h": 19, "amount": 14, "rate": 5, "regen": 0.4 },
        { "id": "sink-1", "type": "zone", "as": "drain", "x": 15, "y": 97.5, "w": 2, "h": 2, "cap": 5 },
        { "id": "sink-2", "type": "zone", "as": "drain", "x": 15, "y": 87.5, "w": 2, "h": 2, "cap": 5 },
        { "id": "sink-3", "type": "zone", "as": "drain", "x": 15, "y": 77.5, "w": 2, "h": 2, "cap": 5 },
        { "id": "field-1", "type": "zone", "as": "field", "x": 7, "y": 61.5, "w": 17, "h": 10, "dir": "left", "strength": 0.45 },
        { "id": "mass-1", "type": "mass", "pts": [[15, 0], [18, 0], [18, 59], [15, 59]] },
        { "id": "exit-1", "type": "zone", "as": "exit", "x": 0, "y": 18, "w": 15, "h": 10 }
      ]
    }
  ]
});
