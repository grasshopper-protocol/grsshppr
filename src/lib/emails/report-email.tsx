import { Html, Head, Body, Container, Text, Heading, Hr, Link } from "@react-email/components";

/**
 * Sent to the operator's safety inbox for every report (#231, RFC-0018 §1).
 * The reported person never gets anything. Plain on purpose: it's a work
 * item, not a product email.
 */
export function ReportEmail({
  reportId,
  reasonLabel,
  details,
  reporterName,
  reporterUrl,
  reportedName,
  reportedUrl,
  sessionUrl,
  createdAt,
}: {
  reportId: string;
  reasonLabel: string;
  details?: string | null;
  reporterName: string;
  reporterUrl?: string | null;
  reportedName: string;
  reportedUrl?: string | null;
  sessionUrl?: string | null;
  createdAt: string;
}) {
  return (
    <Html>
      <Head />
      <Body style={{ fontFamily: "system-ui, sans-serif", backgroundColor: "#fafafa" }}>
        <Container style={{ maxWidth: 560, margin: "0 auto", padding: "32px 16px" }}>
          <Heading as="h2" style={{ fontSize: 20 }}>New report: {reasonLabel}</Heading>
          <Text>
            <strong>Reported:</strong>{" "}
            {reportedUrl ? <Link href={reportedUrl}>{reportedName}</Link> : reportedName}
            <br />
            <strong>By:</strong> {reporterUrl ? <Link href={reporterUrl}>{reporterName}</Link> : reporterName}
            <br />
            <strong>When:</strong> {createdAt}
            {sessionUrl && (
              <>
                <br />
                <strong>Session:</strong> <Link href={sessionUrl}>{sessionUrl}</Link>
              </>
            )}
          </Text>
          <Text style={{ whiteSpace: "pre-wrap", borderLeft: "3px solid #e5e5e5", paddingLeft: 12 }}>
            {details || "No details given."}
          </Text>
          <Hr style={{ margin: "24px 0", borderColor: "#e5e5e5" }} />
          <Text style={{ fontSize: 12, color: "#737373" }}>
            Report {reportId}. To pause this person: pnpm ops:hide &lt;slug&gt; --report {reportId} --note &quot;…&quot;.
            They haven&apos;t been told about this report.
          </Text>
        </Container>
      </Body>
    </Html>
  );
}
