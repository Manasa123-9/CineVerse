const express = require("express");

const {
  authenticate,
} = require("../middleware/auth.middleware");

const {
  createHold,
  getHold,
  cancelHold,
} = require("../controllers/hold.controller");

const router = express.Router();

router.use(authenticate);

router.post("/", createHold);
router.get("/:id", getHold);
router.delete("/:id", cancelHold);

module.exports = router;