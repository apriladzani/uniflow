import React from 'react';
import { avatarSrc } from '../../api/client';

/** The workspace photo, or the workspace initials when it has none. Size, radius and colours come from the caller. */
export const WorkspaceMark: React.FC<{
  workspace: { name: string; imageUrl: string };
  className: string;
  initialsClassName?: string;
  letters?: number;
}> = ({ workspace, className, initialsClassName = 'bg-primary text-on-primary', letters = 2 }) => (
  workspace.imageUrl
    ? <img src={avatarSrc(workspace.imageUrl)} alt="" className={`${className} shrink-0 object-cover`} />
    : <span className={`${className} ${initialsClassName} flex shrink-0 items-center justify-center font-bold`}>{workspace.name.slice(0, letters).toUpperCase()}</span>
);
