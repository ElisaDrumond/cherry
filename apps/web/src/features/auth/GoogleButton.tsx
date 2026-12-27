import googleLogo from "../../assets/google-g.png";
import { Button } from "../../shared/ui/Button";

export function GoogleButton({
  disabled,
  blocked,
  busy,
  onClick,
}: {
  disabled: boolean;
  blocked: boolean;
  busy: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      variant="google"
      fullWidth
      disabled={disabled}
      blocked={blocked}
      busy={busy}
      onClick={onClick}
    >
      {!busy && <img src={googleLogo} alt="" width="20" height="20" />}
      Entrar com Google
    </Button>
  );
}
