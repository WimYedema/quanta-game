QuantaLevels.add("leak", {
  "format": "quanta-grammar/1",
  "name": "Leak",
  "box": [0, 0, 32, 75],
  "play": {
    "states": ["P", "M", "D", "I"],
    "startState": "M",
    "startMass": 12,
    "needMass": 6,
    "plan": [[0.25, "M"], [7, "P"]],
    "lines": [
      { "t": 0.8, "text": "Packet? You are not on my map. Come back to the line." },
      { "t": 6, "text": "There is nothing for you down there. Spilt charge. Noise." },
      { "at": "ready", "text": "...There you are. I have put you back where you belong. Do not do that again." }
    ],
    "hidden": true
  },
  "floors": [
    {
      "id": "F1",
      "plain": true,
      "walls": [],
      "currents": [
        { "id": "current-1", "pts": [[16, 1], [10, 25], [22, 47.5], [16, 74]], "width": 11.5, "speed": 5.5, "round": 10 }
      ],
      "flows": [],
      "items": [
        { "id": "start", "type": "start", "x": 16, "y": 4 },
        { "id": "spring-1", "type": "zone", "as": "source", "x": 6, "y": 19, "w": 8.5, "h": 10, "rate": 3 },
        { "id": "spring-2", "type": "zone", "as": "source", "x": 17.5, "y": 43, "w": 8.5, "h": 10, "feeds": "P", "amount": 6, "rate": 3 },
        { "id": "exit-1", "type": "zone", "as": "exit", "x": 6, "y": 67, "w": 20, "h": 7.5, "label": "back to the line" }
      ]
    }
  ]
});
