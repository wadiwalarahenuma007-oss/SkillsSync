const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const { requireApprovedMentor } = require('../middleware/roleMiddleware');
const ctrl = require('../controllers/sessionController');

router.post('/', protect, requireApprovedMentor, ctrl.createSession);
router.get('/mine', protect, ctrl.getStudentSessions);
router.get('/mentor', protect, requireApprovedMentor, ctrl.getMentorSessions);
router.get('/stats', protect, ctrl.getSessionStats);
router.put('/:id/status', protect, requireApprovedMentor, ctrl.updateSessionStatus);
router.put('/:id/meeting-link', protect, requireApprovedMentor, ctrl.updateMeetingLink);

module.exports = router;
