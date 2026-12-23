# Security Policy

This is still in early development, so we treat all vulnerabilities after login as normal bugs. Please open a normal issue for them.

If you have a vulnerability that doesn't require an account to exploit or allows creating an account where it shouldn't be possible: Please raise this privately at [contact@derdilla.com](mailto://contact@derdilla.com), so we can publish patches before details.

# Thread Model

We are securing:
- Server: Private user information and project contents
- Server: The host (unrelated data and availability of other services)
- Frontend: Authentication secrets from other users
- Frontend: Contents of other projects

```
+---------+  HTTP/WS  +---------+  untrusted   +----------------+
| Client  | ----|---> | Server  | -----------> | Sandbox        |
| /Hacker | <---|---- | +sqlite | <----------- |  +----------+  |
+---------+     |     +---------+  .pdf, log   |  | Compiler |  |
              nginx                            |  +----------+  |
                                               +----------------+
```


Against:
- Hackers without or with project-bound accounts
- Users with non-administrator accounts
- Write & compile allowed members of a shared project

Attack scenarios and mitigation are:
- Uses a LaTeX/Typst compiler to execute arbitrary code on the host.
  - We mitigate this by sandboxing the compiler
- Uses logic errors to escalate privileges, e.g. creating admin accounts, acquiring project ownership
- Uses authentication bug to circumvent checks
  - We mitigate this by centrally checking permissions during route registration
- Finds problem class not covered here
- XSS
  - We use ideomatic vuejs and minimize dependencies

Assumptions:
- Our dependencies (especially bubblewrap) are secure
- Deployments correctly setup sandboxing and use an up-to-date linux-kernel
- Axum/Tower middleware checks authentication

Not protecting against:
- Malicious administrator
- Coordinated denial of service of bot-nets
- Attackers breaking cryptographic primitives
- Sophisticated/Targeted supply-chain attacks
- User errors like bad passwords or installing malware
