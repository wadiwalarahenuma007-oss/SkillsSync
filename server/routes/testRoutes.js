const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const { requireApprovedMentor } = require('../middleware/roleMiddleware');
const ctrl = require('../controllers/testController');

router.get('/mine', protect, requireApprovedMentor, ctrl.getMentorTests);
router.get('/stats', protect, ctrl.getStudentStats);
router.get('/', protect, ctrl.getActiveTests);
router.post('/', protect, requireApprovedMentor, ctrl.createTest);
router.get('/:id', protect, ctrl.getTestById);
router.post('/:id/attempt', protect, ctrl.submitAttempt);
router.get('/:id/attempts', protect, requireApprovedMentor, ctrl.getTestAttempts);

module.exports = router;
