import { motion } from "framer-motion";

// ==========================================
// REVEAL ON SCROLL
// ==========================================
// Fades content up once when it enters the viewport. The app-wide
// <MotionConfig reducedMotion="user"> removes the movement for users who
// prefer reduced motion (opacity still changes, instantly).

function Reveal({ as = "div", delay = 0, y = 20, className, children, ...props }) {
  const Component = motion[as] || motion.div;
  return (
    <Component
      className={className}
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.2 }}
      transition={{ duration: 0.6, delay, ease: [0.22, 1, 0.36, 1] }}
      {...props}
    >
      {children}
    </Component>
  );
}

export default Reveal;
