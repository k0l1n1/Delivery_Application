import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import {
  createPaymentVerificationProof,
  getSessionFromRequest,
  verifyPaymentOrderProof,
} from '@/lib/server/session';
import { enforceRateLimit } from '@/lib/server/rate-limit';

export async function POST(request: NextRequest) {
  const rateLimited = enforceRateLimit(request, 'pay:verify', 25, 10 * 60 * 1000);
  if (rateLimited) return rateLimited;

  const session = getSessionFromRequest(request);
  if (!session) {
    return NextResponse.json(
      { success: false, message: 'Please sign in to verify payment.' },
      { status: 401 }
    );
  }

  try {
    const body = await request.json();
    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      is_simulated,
      orderProofToken,
    } = body;

    if (!razorpay_order_id || !razorpay_payment_id) {
      return NextResponse.json(
        { success: false, message: 'Missing transaction credentials' },
        { status: 400 }
      );
    }

    const orderProof = verifyPaymentOrderProof(orderProofToken);
    if (
      !orderProof ||
      orderProof.userId !== session.id ||
      orderProof.razorpayOrderId !== razorpay_order_id
    ) {
      return NextResponse.json(
        { success: false, message: 'Invalid or expired payment order session' },
        { status: 403 }
      );
    }

    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    const hasRealSecret = Boolean(keySecret && !keySecret.includes('sample'));

    // Never allow simulated bypass once real Razorpay secret keys are configured
    if (!hasRealSecret && is_simulated) {
      const paymentVerificationToken = createPaymentVerificationProof({
        userId: session.id,
        razorpayOrderId: razorpay_order_id,
        razorpayPaymentId: razorpay_payment_id,
        amount: orderProof.amount,
      });
      return NextResponse.json({
        success: true,
        message: 'Payment verified successfully (Test mode simulation)',
        payment_id: razorpay_payment_id,
        order_id: razorpay_order_id,
        paymentVerificationToken,
      });
    }

    if (!hasRealSecret || !razorpay_signature) {
      return NextResponse.json(
        { success: false, message: 'Payment signature verification is required' },
        { status: 400 }
      );
    }

    // Cryptographic HMAC-SHA256 signature verification
    const expectedSignature = crypto
      .createHmac('sha256', keySecret!)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex');

    if (expectedSignature !== razorpay_signature) {
      return NextResponse.json(
        { success: false, message: 'Invalid payment signature verification failed' },
        { status: 400 }
      );
    }

    const paymentVerificationToken = createPaymentVerificationProof({
      userId: session.id,
      razorpayOrderId: razorpay_order_id,
      razorpayPaymentId: razorpay_payment_id,
      amount: orderProof.amount,
    });

    return NextResponse.json({
      success: true,
      message: 'Payment verified and captured successfully',
      payment_id: razorpay_payment_id,
      order_id: razorpay_order_id,
      paymentVerificationToken,
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}
