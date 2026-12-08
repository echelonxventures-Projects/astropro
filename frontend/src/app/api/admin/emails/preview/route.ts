import { NextRequest, NextResponse } from 'next/server';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const format = searchParams.get('format') || 'json';
    const templateName = searchParams.get('templateName');

    // Build backend URL
    let backendUrl = `${API_URL}/admin/emails/preview`;
    if (templateName) {
      backendUrl = `${API_URL}/admin/emails/preview/${templateName}`;
    }
    backendUrl += `?format=${format}`;

    const accessToken = request.cookies.get('access_token')?.value;

    // Forward request to backend
    const response = await fetch(backendUrl, {
      headers: {
        'Content-Type': 'application/json',
        ...(accessToken && { Authorization: `Bearer ${accessToken}` }),
      },
      credentials: 'include',
    });

    if (!response.ok) {
      const error = await response.text();
      return NextResponse.json({ error: 'Backend error', details: error }, { status: response.status });
    }

    // Handle HTML response (for direct preview)
    if (format === 'html' && !templateName) {
      const html = await response.text();
      return new NextResponse(html, {
        headers: { 'Content-Type': 'text/html' },
      });
    }

    const data = await response.json();
    return NextResponse.json(data, { status: response.status });
  } catch (error) {
    console.error('Email preview API error:', error);
    return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
  }
}