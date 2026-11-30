const router = require('express').Router();
const nflTeams = require('../nflTeams');

router.get('/', (req, res) => {
  res.status(200).json([...nflTeams].sort((a, b) => a.name.localeCompare(b.name)));
});

module.exports = router;
