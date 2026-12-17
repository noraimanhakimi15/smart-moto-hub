import logo from '../assets/xone-logo.webp';

// X-One Motorsports logo with an optional line of text under it.
export default function Logo({ children }) {
  return <div className="brand"><img className="brand-logo" src={logo} width="900" height="183" alt="X-One Motorsports" />{children && <small>{children}</small>}</div>;
}
