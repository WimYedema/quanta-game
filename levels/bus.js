QuantaLevels.add("bus", {
  "format": "quanta-grammar/1",
  "name": "Bus",
  "box": [0, 0, 55, 75],
  "play": {
    "states": ["P", "M", "D", "I"],
    "startState": "P",
    "startMass": 22,
    "needMass": 12,
    "plan": [[0.25, "M"], [5.5, "P"]],
    "lines": [
      { "t": 0.6, "text": "The Circuit. Bus lines, packet: the walls carry charge, and charge pushes. Red pushes Plus away, blue pushes Minus away." },
      { "t": 7, "text": "Along the top the plates are the other way round. Keep up." },
      { "at": "ready", "text": "You found the read-out on the side. Read-outs are not always at the top." }
    ],
    "checkpoint": true
  },
  "floors": [
    {
      "id": "F1",
      "plain": true,
      "walls": [
        { "id": "wall-1", "pts": [[2.5, 21], [2.5, 75]], "weight": 0.8, "side": -1, "corners": [], "charge": "P" },
        { "id": "wall-2", "pts": [[12.7, 24], [12.7, 75]], "weight": 0.8, "side": -1, "corners": [], "charge": "M" },
        { "id": "wall-3", "pts": [[13.5, 11.1], [43.5, 11.1]], "weight": 1.5, "side": 1, "corners": [], "charge": "P" },
        { "id": "wall-4", "pts": [[16.5, 21.5], [42.5, 21.5]], "weight": 1.5, "side": 1, "corners": [], "charge": "M" },
        { "id": "wall-5", "pts": [[42, 22.5], [42, 60.5]], "weight": 0.8, "side": -1, "corners": [], "charge": "P" },
        { "id": "wall-6", "pts": [[52.2, 16.5], [52.2, 60.5]], "weight": 0.8, "side": -1, "corners": [], "charge": "P" }
      ],
      "currents": [
        { "id": "current-1", "pts": [[8, 74.5], [8, 16.5], [47.5, 16.5], [47.5, 65], [53, 65]], "width": 12.5, "speed": 9.5, "round": 8 }
      ],
      "flows": [],
      "items": [
        { "id": "start", "type": "start", "x": 8, "y": 70 },
        { "id": "sink-1", "type": "zone", "as": "drain", "x": 11.6, "y": 57.5, "w": 1.1, "h": 2.5, "cap": 4 },
        { "id": "sink-2", "type": "zone", "as": "drain", "x": 11.6, "y": 45, "w": 1.1, "h": 2.5, "cap": 4 },
        { "id": "sink-3", "type": "zone", "as": "drain", "x": 11.6, "y": 32.5, "w": 1.1, "h": 2.5, "cap": 4 },
        { "id": "sink-4", "type": "zone", "as": "drain", "x": 21, "y": 12, "w": 2.5, "h": 1.1, "cap": 4 },
        { "id": "sink-5", "type": "zone", "as": "drain", "x": 32, "y": 12, "w": 2.5, "h": 1.1, "cap": 4 },
        { "id": "sink-6", "type": "zone", "as": "drain", "x": 42.9, "y": 40, "w": 1.1, "h": 2.5, "cap": 4 },
        { "id": "sink-7", "type": "zone", "as": "drain", "x": 51.1, "y": 47.5, "w": 1.1, "h": 2.5, "cap": 4 },
        { "id": "mass-1", "type": "mass", "pts": [[14, 22.5], [42, 22.5], [42, 75], [14, 75]] },
        { "id": "exit-1", "type": "zone", "as": "exit", "x": 50, "y": 61.5, "w": 5, "h": 8, "label": "east port" }
      ]
    }
  ]
});
