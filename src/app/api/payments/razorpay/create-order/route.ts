import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { createPaymentOrderProof, getSessionFromRequest } from '@/lib/server/session';
import { enforceRateLimit } from '@/lib/server/rate-limit';

export async function POST(request: NextRequest) {
  const rateLimited = enforceRateLimit(request, 'pay:create', 25, 10 * 60 * 1000);
  if (rateLimited) return rateLimited;

  const session = getSessionFromRequest(request);
  if (!session) {
    return NextResponse.json({ error: 'Please sign in to initiate payment.' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { amount, currency = 'INR', receipt } = body;
    const roundedAmount = Math.round(Number(amount));

    if (!Number.isFinite(roundedAmount) || roundedAmount <= 0) {
      return NextResponse.json({ error: 'Invalid order amount' }, { status: 400 });
    }

    const keyId = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;

    // If real Razorpay keys are provided, call Razorpay standard orders API
    if (keyId && keySecret && !keyId.includes('sample') && !keySecret.includes('sample')) {
      const auth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
      const response = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Basic ${auth}`,
        },
        body: JSON.stringify({
          amount: roundedAmount, // in paise
          currency,
          receipt: receipt || `rcpt_${Date.now()}`,
          payment_capture: 1,
        }),
      });

      const orderData = await response.json();
      if (!response.ok) {
        return NextResponse.json({ error: orderData.error?.description || 'Razorpay order creation failed' }, { status: response.status });
      }

      const orderProofToken = createPaymentOrderProof({
        userId: session.id,
        razorpayOrderId: orderData.id,
        amount: roundedAmount,
      });

      return NextResponse.json({ ...orderData, orderProofToken });
    }

    // Test simulator response (only when live Razorpay keys are not configured)
    const mockOrderId = `order_${crypto.randomBytes(8).toString('hex')}`;
    const orderProofToken = createPaymentOrderProof({
      userId: session.id,
      razorpayOrderId: mockOrderId,
      amount: roundedAmount,
    });

    return NextResponse.json({
      id: mockOrderId,
      entity: 'order',
      amount: roundedAmount,
      currency: currency,
      receipt: receipt || `rcpt_${Date.now()}`,
      status: 'created',
      is_simulated: true,
      orderProofToken,
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Server error' }, { status: 500 });
  }
}
