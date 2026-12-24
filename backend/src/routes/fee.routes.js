import express from 'express';
const router = express.Router();
import { createInvoice, recordPayment, getFeeSummary, getTransactionHistory, updateInvoice, deleteInvoice, updatePayment, deletePayment } from '../controllers/feeController.js';
import { getInvoiceById } from '../controllers/invoice.controller.js';
import { getPaymentById } from '../controllers/payment.controller.js';
import { generateUpiUri, submitPayment, getPendingPayments, verifyPayment } from '../controllers/paymentController.js';
import { authMiddleware, roleMiddleware } from '../middlewares/authMiddleware.js';
import { schoolValidityMiddleware, requireSchoolContext } from '../middlewares/schoolMiddleware.js';
import { requireFeature } from '../middlewares/feature.middleware.js';
import { FEATURES } from '../config/features.js';
import { validate } from '../validators/validate.js';
import {
  createInvoiceSchema,
  updateInvoiceSchema,
  recordPaymentSchema,
  updatePaymentSchema,
  submitUpiPaymentSchema,
  verifyPaymentSchema,
} from '../validators/feeSchemas.js';
import { feeSummaryQuerySchema, feeHistoryQuerySchema, paginationQuerySchema } from '../validators/paginationSchemas.js';
import { uploadImage } from '../utils/cloudinary.js';

router.use(authMiddleware);
router.use(schoolValidityMiddleware);
router.use(requireSchoolContext);
router.use(requireFeature(FEATURES.FEES));

router.get('/summary', roleMiddleware(['ADMIN', 'ACCOUNTS', 'STUDENT']), validate({ query: feeSummaryQuerySchema }), getFeeSummary);
router.get('/history', roleMiddleware(['ADMIN', 'ACCOUNTS', 'STUDENT']), validate({ query: feeHistoryQuerySchema }), getTransactionHistory);
router.get('/invoices/:id', roleMiddleware(['ADMIN', 'ACCOUNTS', 'STUDENT']), getInvoiceById);
router.get('/payments/:id', roleMiddleware(['ADMIN', 'ACCOUNTS', 'STUDENT']), getPaymentById);

router.post('/invoice', roleMiddleware(['ADMIN', 'ACCOUNTS']), validate({ body: createInvoiceSchema }), createInvoice);
router.put('/invoice/:id', roleMiddleware(['ADMIN', 'ACCOUNTS']), validate({ body: updateInvoiceSchema }), updateInvoice);
router.delete('/invoice/:id', roleMiddleware(['ADMIN', 'ACCOUNTS']), deleteInvoice);

router.post('/payment', roleMiddleware(['ADMIN', 'ACCOUNTS']), validate({ body: recordPaymentSchema }), recordPayment);
router.put('/payment/:id', roleMiddleware(['ADMIN', 'ACCOUNTS']), validate({ body: updatePaymentSchema }), updatePayment);
router.delete('/payment/:id', roleMiddleware(['ADMIN', 'ACCOUNTS']), deletePayment);

// UPI Payment Routes
router.get('/upi/pending', roleMiddleware(['ADMIN', 'ACCOUNTS']), validate({ query: paginationQuerySchema }), getPendingPayments);
router.get('/upi/:invoiceId/uri', roleMiddleware(['STUDENT', 'ADMIN', 'ACCOUNTS']), generateUpiUri);
router.post('/upi/:invoiceId/submit', roleMiddleware(['STUDENT', 'ADMIN', 'ACCOUNTS']), uploadImage.single('screenshot'), validate({ body: submitUpiPaymentSchema }), submitPayment);
router.post('/upi/:paymentId/verify', roleMiddleware(['ADMIN', 'ACCOUNTS']), validate({ body: verifyPaymentSchema }), verifyPayment);

export default router;
