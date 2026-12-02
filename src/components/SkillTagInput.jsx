import { useState, useRef, useEffect, useMemo } from 'react';
import { Award, Plus, Search, X } from 'lucide-react';

export const SUGGESTED_SKILLS = [
  // Programming Languages
  'Python',
  'C',
  'C++',
  'Java',
  'JavaScript',
  'TypeScript',
  'Go',
  'Rust',
  'Kotlin',
  'Swift',
  'Dart',
  'PHP',
  'Ruby',
  'R',
  'SQL',
  'Bash / Shell Scripting',

  // AI, ML & Data Science
  'Machine Learning',
  'Deep Learning',
  'Natural Language Processing',
  'Computer Vision',
  'Generative AI',
  'LLM Engineering',
  'RAG & Vector Databases',
  'PyTorch',
  'TensorFlow',
  'Keras',
  'Scikit-Learn',
  'OpenCV',
  'Hugging Face',
  'Pandas',
  'NumPy',
  'Data Science',
  'Data Analytics',
  'Power BI',
  'Tableau',
  'Apache Spark',
  'Hadoop',

  // Web & Mobile Development
  'React',
  'Next.js',
  'Vue.js',
  'Angular',
  'Node.js',
  'Express.js',
  'Django',
  'Flask',
  'FastAPI',
  'Spring Boot',
  'HTML5 & CSS3',
  'Tailwind CSS',
  'REST APIs',
  'GraphQL',
  'WebSockets',
  'Flutter',
  'React Native',
  'Android Development',
  'iOS Development',

  // Databases, Cloud & DevOps
  'MongoDB',
  'PostgreSQL',
  'MySQL',
  'Redis',
  'Firebase',
  'Supabase',
  'Docker',
  'Kubernetes',
  'AWS',
  'Google Cloud (GCP)',
  'Microsoft Azure',
  'Terraform',
  'Ansible',
  'Jenkins',
  'GitHub Actions',
  'CI/CD',
  'Linux',
  'Git & GitHub',
  'Nginx',
  'Microservices',

  // Cyber Security
  'Cyber Security',
  'Ethical Hacking',
  'Penetration Testing',
  'Network Security',
  'Cryptography',
  'OWASP Top 10',
  'SOC Analysis',
  'Wireshark',
  'Burp Suite',
  'Digital Forensics',

  // ECE, EEE & Robotics
  'Embedded Systems',
  'IoT',
  'VLSI Design',
  'Verilog',
  'VHDL',
  'PCB Design',
  'Arduino',
  'Raspberry Pi',
  'ESP32',
  'RTOS',
  'MATLAB',
  'Simulink',
  'Digital Signal Processing',
  'Control Systems',
  'Power Systems',
  'Power Electronics',
  'PLC & SCADA',
  'Robotics',
  'ROS',

  // Mechanical & Civil Engineering
  'AutoCAD',
  'SolidWorks',
  'CATIA',
  'ANSYS',
  'Fusion 360',
  'Creo',
  'FEA & CFD',
  'CNC & CAD/CAM',
  '3D Printing',
  'STAAD.Pro',
  'ETABS',
  'Revit / BIM',
  'Primavera P6',
  'Surveying & GIS',
  'Structural Analysis',

  // CS Core, QA & Design
  'Data Structures & Algorithms',
  'System Design',
  'Software Architecture',
  'Object-Oriented Programming',
  'Operating Systems',
  'Computer Networks',
  'DBMS',
  'Selenium',
  'Playwright',
  'Jest & Vitest',
  'Postman',
  'Figma',
  'UI/UX Design',
  'Blockchain & Web3',
  'Quantum Computing',
  'Agile & Scrum',
  'Technical Writing',
];

export default function SkillTagInput({ skills = [], onChange }) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState(0);
  const containerRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [open]);

  const lowerExisting = useMemo(
    () => new Set(skills.map((s) => s.trim().toLowerCase())),
    [skills]
  );

  const filteredSuggestions = useMemo(() => {
    const q = query.trim().toLowerCase();
    const pool = SUGGESTED_SKILLS.filter((s) => !lowerExisting.has(s.toLowerCase()));
    if (!q) return pool.slice(0, 25);
    return pool.filter((s) => s.toLowerCase().includes(q));
  }, [query, lowerExisting]);

  const trimmedQuery = query.trim();
  const canAddCustom =
    trimmedQuery.length > 0 &&
    !lowerExisting.has(trimmedQuery.toLowerCase()) &&
    !filteredSuggestions.some((s) => s.toLowerCase() === trimmedQuery.toLowerCase());

  const dropdownItems = useMemo(() => {
    const items = filteredSuggestions.map((label) => ({ type: 'preset', label }));
    if (canAddCustom) {
      items.push({ type: 'custom', label: trimmedQuery });
    }
    return items;
  }, [filteredSuggestions, canAddCustom, trimmedQuery]);

  const addSkill = (rawSkill) => {
    const clean = (rawSkill || '').trim();
    if (!clean || lowerExisting.has(clean.toLowerCase())) return;
    onChange([...skills, clean]);
    setQuery('');
    setHighlightIdx(0);
    inputRef.current?.focus();
  };

  const removeSkill = (skillToRemove) => {
    onChange(skills.filter((s) => s !== skillToRemove));
  };

  const handleKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setHighlightIdx((idx) => (dropdownItems.length ? (idx + 1) % dropdownItems.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setOpen(true);
      setHighlightIdx((idx) =>
        dropdownItems.length ? (idx - 1 + dropdownItems.length) % dropdownItems.length : 0
      );
    } else if (e.key === 'Enter' || e.key === ',') {
      if (trimmedQuery || (open && dropdownItems[highlightIdx])) {
        e.preventDefault();
        const picked = dropdownItems[highlightIdx]?.label || trimmedQuery;
        if (picked) addSkill(picked);
      }
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  return (
    <div ref={containerRef} className="space-y-2.5">
      {/* Tagged Skills Display Area (Above) */}
      <div className="min-h-[44px] rounded-2xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F8F5]/75 dark:bg-slate-800/60 px-3 py-2.5 flex flex-wrap items-center gap-1.5">
        <Award className="h-4 w-4 text-[#387E89] flex-shrink-0 mr-1" />
        {skills.length === 0 ? (
          <span className="text-xs text-slate-400">
            No skills tagged yet — search below to add your skills
          </span>
        ) : (
          skills.map((skill) => (
            <span
              key={skill}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white dark:bg-slate-800 text-[#2D6D76] dark:text-[#8DD7CF] border border-[#CFE2DE] dark:border-slate-600 px-2.5 py-1 text-xs font-semibold shadow-[0_1px_2px_rgba(56,126,137,0.06)]"
            >
              <span>{skill}</span>
              <button
                type="button"
                onClick={() => removeSkill(skill)}
                aria-label={`Remove ${skill}`}
                className="rounded-full p-0.5 text-[#387E89]/70 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-slate-700 transition-colors"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))
        )}
      </div>

      {/* Dedicated Search & Add Skill Input (Below) */}
      <div className="relative">
        <div
          className={`w-full rounded-2xl border bg-white dark:bg-slate-800/90 px-3.5 py-2.5 flex items-center gap-2.5 transition-all ${
            open
              ? 'border-[#387E89] ring-2 ring-[#387E89]/20'
              : 'border-[#E5EAE7] dark:border-slate-700 hover:border-[#387E89]/50'
          }`}
        >
          <Search className="h-4 w-4 text-[#387E89] flex-shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onFocus={() => setOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setHighlightIdx(0);
              setOpen(true);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Search technical skills (e.g. Python, React, VLSI, AutoCAD)..."
            className="w-full bg-transparent text-sm text-[#26363A] dark:text-white placeholder:text-slate-400 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              aria-label="Clear skill search"
              className="p-0.5 rounded-full text-slate-400 hover:text-slate-600"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {open && dropdownItems.length > 0 && (
          <div
            data-lenis-prevent
            className="absolute left-0 right-0 mt-1.5 z-50 rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-[#DCE6E3] dark:border-slate-700 shadow-[0_14px_38px_rgba(38,54,58,0.14)] overflow-hidden animate-slideUp"
          >
            <div className="px-3.5 py-1.5 border-b border-[#E5EAE7]/70 dark:border-slate-800 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400">
              <span>{trimmedQuery ? `Matching "${trimmedQuery}"` : 'Technical Skills'}</span>
              <span>Scroll &amp; tap to tag</span>
            </div>
            <div className="max-h-56 overflow-y-auto no-scrollbar p-1.5 space-y-0.5">
              {dropdownItems.map((item, idx) => {
                const isHighlighted = idx === highlightIdx;
                return (
                  <button
                    key={`${item.type}-${item.label}`}
                    type="button"
                    onMouseEnter={() => setHighlightIdx(idx)}
                    onClick={() => addSkill(item.label)}
                    className={`w-full px-3 py-2 rounded-xl text-left flex items-center justify-between gap-2 text-xs sm:text-sm transition-colors ${
                      isHighlighted
                        ? 'bg-[#EBF5F3] dark:bg-[#387E89]/25 text-[#2D6D76] dark:text-[#8DD7CF] font-bold'
                        : 'text-[#26363A] dark:text-slate-200 hover:bg-[#F7F8F5] dark:hover:bg-slate-800'
                    }`}
                  >
                    <span className="flex items-center gap-2 truncate">
                      {item.type === 'custom' ? (
                        <>
                          <Plus className="h-3.5 w-3.5 text-[#387E89] flex-shrink-0" />
                          <span>Add &ldquo;{item.label}&rdquo;</span>
                        </>
                      ) : (
                        <span>{item.label}</span>
                      )}
                    </span>
                    <span className="text-[10px] font-bold text-[#387E89] flex-shrink-0">+ Tag</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
