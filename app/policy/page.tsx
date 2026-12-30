export default function Policy() {
    return (
        <div className="flex flex-col gap-6 w-full max-w-4xl mx-auto p-6 bg-gray-50">
            <div className="w-full bg-white p-6 rounded-xl shadow border border-gray-200 [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:space-y-1.5 [&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:space-y-1.5">
                <h1>Privacy Policy (Meta & Indian DPDP Act Compliant)</h1>
                <p>Effective Date: December 30, 2026</p>
                <p>Last Updated: December 30, 2026</p>
                <p>
                    This Privacy Policy describes how <b>[SherSoft]</b> ("we," "us," or "our") collects, processes,
                    stores, and protects personal data when businesses ("Clients") and their end users ("Customers")
                    interact with our WhatsApp messaging, billing notification, and customer communication software
                    platform ("Service").
                </p>
                <p>
                    We operate in compliance with the{" "}
                    <b>
                        Digital Personal Data Protection Act, 2023 (India), the Information Technology Act, 2000, and
                        Meta Platform Terms & WhatsApp Business Messaging Policies
                    </b>
                    .
                </p>
                <ol>
                    <li>
                        <h2>Role as Data Processor and Data Fiduciary</h2>
                    </li>
                    <ul>
                        <li>
                            <p>
                                <b>Business Clients (Data Fiduciaries):</b> Businesses that onboard onto our platform to
                                send invoices, transactional alerts, or manage customer conversations act as the{" "}
                                <b>Data Fiduciaries</b> for their Customers' personal data. Clients are solely
                                responsible for obtaining valid consent/opt-in from their Customers before initiating
                                WhatsApp messages.
                            </p>
                        </li>
                        <li>
                            <p>
                                <b>Our Platform (Data Processor):</b> We act strictly as a <b>Data Processor</b> on
                                behalf of our Clients, transmitting, routing, and logging messages via the official{" "}
                                <b>Meta WhatsApp Cloud API</b> solely according to our Clients' instructions.
                            </p>
                        </li>
                    </ul>
                    <li>
                        <h2>Information We Collect and Process</h2>
                    </li>
                    <p>
                        When you use our platform or interact with a Client's WhatsApp Business number powered by our
                        Service, we process:
                    </p>
                    <ul>
                        <li>
                            <p>
                                <b>Client Account Information:</b> Business name, authorized representative name, email
                                address, registered WhatsApp Business numbers, Meta Phone Number IDs, and business
                                verification records (such as GST registration or shop licenses).
                            </p>
                        </li>
                        <li>
                            <p>
                                <b>Customer Messaging & Billing Data:</b> Customer name, customer reference number,
                                WhatsApp phone number, message text, delivery timestamps, WhatsApp Message IDs (wamid),
                                and transactional attachments (such as PDF invoices, receipts, or product images)
                                submitted by the Client or sent by the Customer.
                            </p>
                        </li>
                        <li>
                            <p>
                                <b>Technical & API Logs:</b>API authentication logs, webhook delivery statuses, and
                                diagnostic error logs required to maintain service reliability and prevent abuse.
                            </p>
                        </li>
                    </ul>
                    <li>
                        <h2>How We Use Information</h2>
                    </li>
                    <p>We process collected data strictly to:</p>
                    <ol>
                        <li>
                            <p>
                                <b>Deliver Transactional & Customer Messages:</b> Dispatch invoices, bills, receipts,
                                and customer support replies through the official Meta WhatsApp Business Platform.
                            </p>
                        </li>
                        <li>
                            <p>
                                <b>Route Two-Way Conversations:</b> Forward incoming Customer inquiries to the
                                respective Client's registered mobile device or dashboard and route Client replies back
                                to the originating Customer.
                            </p>
                        </li>
                        <li>
                            <p>
                                <b>Maintain Audit & Delivery Logs:</b> Record message delivery status (SENT, RECEIVED)
                                and attachment metadata (is_pdf_contains, is_media_contains) for Client billing
                                reconciliation.
                            </p>
                        </li>
                        <li>
                            <p>
                                <b>Ensure Security & Compliance:</b> Detect unauthorized API access, prevent spam, and
                                comply with Meta's messaging policies and applicable Indian laws.
                            </p>
                        </li>
                    </ol>
                    <p>
                        We do not sell, rent, trade, or use Customer phone numbers or message contents for third-party
                        advertising, profiling, or marketing.
                    </p>
                    <li>
                        <h2>Sharing of Information with Third Parties</h2>
                        <p>
                            We share data only with essential infrastructure and technology providers required to
                            operate the Service:
                        </p>
                        <ul>
                            <li>
                                <p>
                                    <b>Meta Platforms, Inc. (WhatsApp Cloud API):</b> Message payloads, recipient phone
                                    numbers, and media attachments are transmitted through Meta's official WhatsApp
                                    Business API to deliver messages. Meta processes this data in accordance with the{" "}
                                    <a href="https://www.facebook.com/legal/terms/dataprocessing">
                                        WhatsApp Business Data Processing Terms.
                                    </a>
                                </p>
                            </li>
                            <li>
                                <p>
                                    <b>Cloud & Database Hosting Providers:</b> Encrypted database and server
                                    infrastructure providers (such as Supabase and Cloudflare/Vercel) acting under
                                    strict confidentiality and data protection obligations.
                                </p>
                            </li>
                            <li>
                                <p>
                                    <b>Legal & Regulatory Authorities:</b> Where required by applicable Indian law,
                                    court order, or statutory government request.
                                </p>
                            </li>
                        </ul>
                    </li>
                    <li>
                        <h2>Data Retention and Deletion</h2>
                        <ul>
                            <li>
                                <p>
                                    <b>Temporary Media Handling:</b> Files (such as PDF invoices and images) uploaded
                                    through our API are relayed to Meta's Media API for delivery and are not permanently
                                    exposed on public directories.
                                </p>
                            </li>
                            <li>
                                <p>
                                    <b>Account & Message Logs:</b> We retain Client account records and message delivery
                                    logs for as long as the Client's account remains active or as required under Indian
                                    tax and accounting laws.
                                </p>
                            </li>
                            <li>
                                <p>
                                    <b>User Data Deletion Requests:</b> Customers or Clients may request deletion of
                                    their personal data at any time by contacting the respective Business Client or
                                    emailing us at [privacy@sherreview.live]. Verified deletion requests are processed
                                    within <b>15 business days</b>.
                                </p>
                            </li>
                        </ul>
                    </li>
                    <li>
                        <h2>Data Security</h2>
                        <p>We implement industry-standard technical and organizational safeguards, including:</p>
                        <ul>
                            <li>
                                <p>HTTPS/TLS encryption for all API and webhook transmissions.</p>
                            </li>
                            <li>
                                <p>Cryptographic webhook signature verification and secret API key authentication.</p>
                            </li>
                            <li>
                                <p>
                                    Role-based access control (RBAC) and database tenant isolation so one Client cannot
                                    access another Client's customer records.
                                </p>
                            </li>
                        </ul>
                    </li>
                    <li>
                        <h2>Your Rights Under Indian Law (DPDP Act, 2023)</h2>
                        <p>Individuals whose data is processed through our platform have the right to:</p>
                        <ul>
                            <li>
                                <p>Request access to a summary of their personal data processed by us.</p>
                            </li>
                            <li>
                                <p>Request correction or erasure of inaccurate or no-longer-necessary personal data.</p>
                            </li>
                            <li>
                                <p>
                                    Withdraw consent for future WhatsApp communications by replying "STOP" or contacting
                                    the respective Business Client directly.
                                </p>
                            </li>
                            <li>
                                <p>Register a grievance with our Grievance Officer.</p>
                            </li>
                        </ul>
                    </li>
                    <li>
                        <h2>Grievance Officer & Contact Information</h2>
                        <p>
                            In accordance with the Information Technology Act, 2000 and the Digital Personal Data
                            Protection Act, 2023, any questions, data deletion requests, or complaints may be directed
                            to:
                        </p>
                        <ul>
                            <li>
                                <p>
                                    <b>Entity Name:</b> [SherSoft]
                                </p>
                            </li>
                            <li>
                                <p>
                                    <b>Grievance Officer:</b> [Abdulla Mufeeth]
                                </p>
                            </li>
                            <li>
                                <p>
                                    <b>Email:</b> [admin@shersoftware.com]
                                </p>
                            </li>
                            <li>
                                <p>
                                    <b>Registered Address:</b> [ShefSoft, Perinthalmanna, Kerala, India]
                                </p>
                            </li>
                        </ul>
                    </li>
                </ol>
            </div>
            <div className="w-full bg-white p-6 rounded-xl shadow border border-gray-200 [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:space-y-1.5 [&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:space-y-1.5">
                <h1>Terms of Service (Client Onboarding & Meta Compliance)</h1>
                <p>Effective Date: December 30, 2026</p>
                <p>
                    These Terms of Service ("Terms") govern access to and use of the WhatsApp messaging and billing
                    notification platform operated by [SherSoft / Your Legal Entity Name] ("Platform," "we," or "us") by
                    any business entity or merchant ("Client," "you").
                </p>
                <ol>
                    <li>
                        <h2>Scope of Service</h2>
                        <p>
                            We provide a multi-tenant software-as-a-service (SaaS) platform that enables Clients to
                            connect dedicated WhatsApp Business numbers via the official Meta WhatsApp Cloud API, send
                            automated billing/invoice notifications (including PDFs and media), and manage two-way
                            customer conversations.
                        </p>
                    </li>
                    <li>
                        <h2>Client Obligations & Meta Policy Compliance</h2>
                        <p>
                            By using our Platform, you agree to comply at all times with the WhatsApp Business Messaging
                            Policy, Meta Commerce Policy, and Indian Telecommunications / DPDP Regulations:
                        </p>
                        <ul>
                            <li>
                                <p>
                                    <b>Mandatory Customer Opt-In:</b> You represent and warrant that you have obtained
                                    clear, verifiable consent (opt-in) from every Customer before sending them WhatsApp
                                    messages or bills via our API.
                                </p>
                            </li>
                            <li>
                                <p>
                                    <b>Prohibited Content:</b> You shall not use the Platform to send unsolicited bulk
                                    spam, fraudulent schemes, adult content, illegal goods, weapons, or any content
                                    prohibited under Meta's Commerce Policy or Indian law.
                                </p>
                            </li>
                            <li>
                                <p>
                                    <b>Accurate Brand Representation:</b> You must provide valid business registration
                                    documents (such as GST Certificate or Trade License) authorizing the display name
                                    configured on your WhatsApp Business number.
                                </p>
                            </li>
                            <li>
                                <p>
                                    <b>24-Hour Messaging Window:</b> You acknowledge that Meta restricts free-form
                                    business messages outside the 24-hour customer service window unless sent via an
                                    approved WhatsApp Message Template.
                                </p>
                            </li>
                        </ul>
                    </li>
                    <li>
                        <h2>Account Suspension & Termination</h2>
                        <p>
                            Meta monitors quality ratings and user block rates on every WhatsApp Business phone number.
                            We reserve the right to immediately suspend or terminate your API access without prior
                            notice if:
                        </p>
                        <ul>
                            <li>
                                <p>
                                    Your phone number receives high spam reports or quality rating downgrades from Meta.
                                </p>
                            </li>
                            <li>
                                <p>You violate Meta's Business Messaging Policies or send unauthorized messages.</p>
                            </li>
                            <li>
                                <p>You fail to pay applicable subscription or messaging usage fees.</p>
                            </li>
                        </ul>
                    </li>
                    <li>
                        <h2>Limitation of Liability</h2>
                        <p>
                            Our Platform relies on third-party infrastructure provided by Meta Platforms, Inc. We are
                            not liable for message delivery delays, template rejections, phone number restrictions, or
                            API downtime caused by Meta, telecom carriers, or internet service disruptions
                        </p>
                    </li>
                    <li>
                        <h2>Governing Law & Jurisdiction</h2>
                        <p>
                            These Terms shall be governed by and construed in accordance with the laws of India. Any
                            disputes arising out of these Terms shall be subject to the exclusive jurisdiction of the
                            courts in <b>Kerala, India.</b>
                        </p>
                    </li>
                    <li>
                        <h2>Contact</h2>
                        <p>
                            For technical support or compliance inquiries, contact <b>[admin@shersoftware.com]</b>.
                        </p>
                    </li>
                </ol>
            </div>
        </div>
    );
}
