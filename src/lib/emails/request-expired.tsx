import {
  Html,
  Head,
  Body,
  Container,
  Section,
  Text,
  Heading,
  Hr,
  Img,
  Link,
} from "@react-email/components";

// Same canonical logo origin as the other emails (see feedback-nudge.tsx).
const LOGO_URL = process.env.EMAIL_LOGO_URL ?? "https://www.grsshppr.org/logo.png";

/** Tells a mentee their request lapsed unanswered, and where to go next (#230). */
export function RequestExpiredEmail({
  recipientName,
  mentorName,
  exploreUrl,
}: {
  recipientName: string;
  mentorName: string;
  exploreUrl: string;
}) {
  return (
    <Html>
      <Head />
      <Body style={{ fontFamily: "system-ui, sans-serif", backgroundColor: "#fafafa" }}>
        <Container style={{ maxWidth: 480, margin: "0 auto", padding: "32px 16px" }}>
          <Img src={LOGO_URL} alt="Grsshppr" width={28} height={28} style={{ marginBottom: 24 }} />
          <Heading as="h2" style={{ fontSize: 20 }}>Your request has closed</Heading>
          <Text>Hi {recipientName},</Text>
          <Text>
            <strong>{mentorName}</strong> didn&apos;t respond in time, so we&apos;ve closed your
            request. It&apos;s not about you: mentors volunteer their time and sometimes miss
            messages.
          </Text>
          <Text>Other mentors may have time this week.</Text>
          <Section style={{ marginTop: 16 }}>
            <Link
              href={exploreUrl}
              style={{
                backgroundColor: "#171717",
                color: "#fafafa",
                padding: "10px 20px",
                borderRadius: 6,
                textDecoration: "none",
                fontSize: 14,
                fontWeight: 500,
              }}
            >
              Find another mentor
            </Link>
          </Section>
          <Hr style={{ margin: "24px 0", borderColor: "#e5e5e5" }} />
          <Text style={{ fontSize: 12, color: "#737373" }}>
            Grsshppr — Free mentoring for tech & design professionals
          </Text>
        </Container>
      </Body>
    </Html>
  );
}
